/**
 * Sync tickets + messages from ticket-system (source) to ticket-system-test (target)
 *
 * Behavior:
 * 1. INSERT new tickets (INSERT OR IGNORE by ticket ID)
 * 2. UPDATE existing tickets if source updatedAt is newer
 *    - Includes closed tickets so target status follows source
 * 3. INSERT new messages for all source tickets (dedup by ID + content)
 * 4. COPY all referenced images from source uploads to target uploads
 *
 * Idempotent: safe to run repeatedly. Already-synced data is skipped.
 * Customer matching: by ID → exact name → substring → Levenshtein
 */
const path = require('path');
const fs = require('fs');
const Sequelize = require('sequelize');
const BASE = '/home/ubuntu/.openclaw/workspace';

const SOURCE_DB = path.join(BASE, 'ticket-system/backend/database.sqlite');
const TARGET_DB = path.join(BASE, 'ticket-system-test/backend/database.sqlite');
const SOURCE_UPLOADS = path.join(BASE, 'ticket-system/backend/uploads');
const TARGET_UPLOADS = path.join(BASE, 'ticket-system-test/backend/uploads');

const sourceDb = new Sequelize({ dialect: 'sqlite', storage: SOURCE_DB, logging: false });
const targetDb = new Sequelize({ dialect: 'sqlite', storage: TARGET_DB, logging: false });

// ── Customer matching ──────────────────────────────────────────────

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function buildCustomerMap(sourceCustomers, targetCustomers) {
  const targetById = new Map();
  const targetByName = new Map();
  const targetList = [];
  for (const c of targetCustomers) {
    targetById.set(c.id, c);
    targetByName.set(c.name, c);
    targetList.push(c);
  }
  const result = new Map();
  for (const sc of sourceCustomers) {
    if (targetById.has(sc.id)) { result.set(sc.name, targetById.get(sc.id)); continue; }
    if (targetByName.has(sc.name)) { result.set(sc.name, targetByName.get(sc.name)); continue; }
    let bestContain = null;
    const sLower = sc.name.toLowerCase();
    for (const tc of targetList) {
      const tLower = tc.name.toLowerCase();
      if (sLower.includes(tLower) || tLower.includes(sLower)) {
        if (!bestContain || tc.name.length > bestContain.name.length) bestContain = tc;
      }
    }
    if (bestContain) { result.set(sc.name, bestContain); continue; }
    let bestDist = Infinity, bestLev = null;
    for (const tc of targetList) {
      const d = levenshtein(sc.name, tc.name);
      if (d < bestDist) { bestDist = d; bestLev = tc; }
    }
    if (bestDist <= 3 && bestLev) { result.set(sc.name, bestLev); continue; }
    result.set(sc.name, null);
  }
  return result;
}

// ── Copy uploads ───────────────────────────────────────────────────

function addMarkdownUploadUrls(urls, text) {
  if (!text) return;
  const matches = String(text).match(/!\[.*?\]\(([^)]+)\)/g);
  if (!matches) return;
  matches.forEach(match => {
    const urlMatch = match.match(/\(([^)]+)\)/);
    if (urlMatch && urlMatch[1].startsWith('/uploads/')) urls.add(urlMatch[1]);
  });
}

function extractFileUrls(rows) {
  const urls = new Set();
  for (const row of rows) {
    // Extract from attachments JSON
    if (row.attachments) {
      try {
        const atts = typeof row.attachments === 'string' ? JSON.parse(row.attachments) : row.attachments;
        for (const att of atts) {
          if (att.url) urls.add(att.url);
          if (att.thumbnail) urls.add(att.thumbnail);
        }
      } catch (e) { /* ignore */ }
    }
    // Extract from content and ticket description markdown image links.
    addMarkdownUploadUrls(urls, row.content);
    addMarkdownUploadUrls(urls, row.description);
  }
  return urls;
}

async function copyUploads(messages) {
  const urls = extractFileUrls(messages);
  if (urls.size === 0) {
    console.log('  No files to copy.');
    return;
  }

  if (!fs.existsSync(TARGET_UPLOADS)) {
    fs.mkdirSync(TARGET_UPLOADS, { recursive: true });
  }

  let copied = 0, skipped = 0, failed = 0;
  for (const url of urls) {
    const filename = path.basename(url);
    const srcFile = path.join(SOURCE_UPLOADS, filename);
    const dstFile = path.join(TARGET_UPLOADS, filename);
    if (!fs.existsSync(srcFile)) {
      skipped++;
      continue;
    }
    if (fs.existsSync(dstFile)) {
      skipped++;
      continue;
    }
    try {
      fs.copyFileSync(srcFile, dstFile);
      copied++;
    } catch (e) {
      console.error(`  ✗ Failed to copy ${filename}: ${e.message}`);
      failed++;
    }
  }
  console.log(`  Files: ${copied} copied, ${skipped} skipped, ${failed} failed`);
}

// ── Main ────────────────────────────────────────────────────────────

(async () => {
  try {
    // Load source data
    const sourceCustomers = await sourceDb.query('SELECT id, name FROM customers', { type: 'SELECT' });
    const sourceTickets = await sourceDb.query('SELECT * FROM tickets ORDER BY createdAt', { type: 'SELECT' });
    console.log(`Source: ${sourceCustomers.length} customers, ${sourceTickets.length} tickets`);

    // Load target data
    const targetCustomers = await targetDb.query('SELECT id, name FROM customers', { type: 'SELECT' });
    const existingTicketIds = await targetDb.query('SELECT id FROM tickets', { type: 'SELECT' });
    const existingIdSet = new Set(existingTicketIds.map(r => r.id));
    console.log(`Target: ${targetCustomers.length} customers, ${existingTicketIds.length} existing tickets`);

    // Find new tickets
    const newTickets = sourceTickets.filter(t => !existingIdSet.has(t.id));
    console.log(`\n=== Step 1: Sync tickets ===`);
    console.log(`  New tickets: ${newTickets.length}`);

    // Find existing tickets that may have updates, including closed tickets.
    const existingSourceTickets = sourceTickets.filter(t => existingIdSet.has(t.id));
    console.log(`  Existing tickets (checking for updates): ${existingSourceTickets.length}`);

    // Build customer mapping
    const customerMap = buildCustomerMap(sourceCustomers, targetCustomers);

    let ticketInserted = 0;
    let ticketUpdated = 0;
    const syncedTicketIds = new Set();
    const updatedTicketIds = new Set();

    // 1a. Insert new tickets
    for (const ticket of newTickets) {
      let finalCustomerId = ticket.customer_id;
      let finalCustomerName = ticket.customer_name;

      if (ticket.customer_name && customerMap.has(ticket.customer_name)) {
        const matched = customerMap.get(ticket.customer_name);
        if (matched) {
          finalCustomerId = matched.id;
          finalCustomerName = matched.name;
        }
      }

      const ticketColumns = [
        'id', 'title', 'description', 'customer_id', 'customer_name',
        'channel', 'channel_user_id', 'session_id', 'priority', 'stage',
        'product_line', 'platform_version', 'deploy_region', 'category',
        'status', 'assignee_id', 'assignee_name', 'assigned_at',
        'resolved_at', 'sla_deadline', 'createdAt', 'updatedAt'
      ];

      const values = ticketColumns.map(col => {
        const val = col === 'customer_id' ? finalCustomerId
                  : col === 'customer_name' ? finalCustomerName
                  : ticket[col];
        return val === undefined ? null : val;
      });

      const placeholders = ticketColumns.map(() => '?').join(', ');
      const sql = `INSERT OR IGNORE INTO tickets (${ticketColumns.join(', ')}) VALUES (${placeholders})`;

      try {
        await targetDb.query(sql, { replacements: values, type: 'INSERT' });
        syncedTicketIds.add(ticket.id);
        ticketInserted++;
      } catch (err) {
        console.error(`  ✗ Failed to insert ticket "${ticket.title}" (id=${ticket.id}): ${err.message}`);
      }
    }
    console.log(`  Inserted: ${ticketInserted}`);

    // 1b. Update existing tickets if source is newer
    const ticketColumns = [
      'id', 'title', 'description', 'customer_id', 'customer_name',
      'channel', 'channel_user_id', 'session_id', 'priority', 'stage',
      'product_line', 'platform_version', 'deploy_region', 'category',
      'status', 'assignee_id', 'assignee_name', 'assigned_at',
      'resolved_at', 'sla_deadline', 'updatedAt'
    ];

    for (const ticket of existingSourceTickets) {
      // Skip if source is not newer
      const targetTicket = await targetDb.query('SELECT updatedAt FROM tickets WHERE id = ?', { replacements: [ticket.id], type: 'SELECT' });
      if (targetTicket.length > 0 && targetTicket[0].updatedAt >= ticket.updatedAt) continue;

      let finalCustomerId = ticket.customer_id;
      let finalCustomerName = ticket.customer_name;
      if (ticket.customer_name && customerMap.has(ticket.customer_name)) {
        const matched = customerMap.get(ticket.customer_name);
        if (matched) {
          finalCustomerId = matched.id;
          finalCustomerName = matched.name;
        }
      }

      const setClauses = ticketColumns.filter(c => c !== 'id').map(col => {
        const val = col === 'customer_id' ? finalCustomerId
                  : col === 'customer_name' ? finalCustomerName
                  : ticket[col];
        return `${col} = ?`;
      });
      const values = ticketColumns.filter(c => c !== 'id').map(col => {
        const val = col === 'customer_id' ? finalCustomerId
                  : col === 'customer_name' ? finalCustomerName
                  : ticket[col];
        return val === undefined ? null : val;
      });
      values.push(ticket.id);

      const sql = `UPDATE tickets SET ${setClauses.join(', ')} WHERE id = ?`;
      try {
        await targetDb.query(sql, { replacements: values, type: 'UPDATE' });
        updatedTicketIds.add(ticket.id);
        ticketUpdated++;
      } catch (err) {
        console.error(`  ✗ Failed to update ticket "${ticket.title}" (id=${ticket.id}): ${err.message}`);
      }
    }
    if (ticketUpdated > 0) {
      console.log(`  Updated: ${ticketUpdated}`);
    }
    console.log(`  Tickets: ${ticketInserted} new, ${ticketUpdated} updated`);

    // ── Step 2: Sync messages ──────────────────────────────────────
    console.log(`\n=== Step 2: Sync messages ===`);

    // Sync messages for every source ticket. This backfills messages on closed tickets too.
    const syncMsgTicketIds = new Set(sourceTickets.map(t => t.id));
    console.log(`  Tickets to check for new messages: ${syncMsgTicketIds.size} (all source tickets)`);

    // Batch query in chunks
    const chunkSize = 100;
    const chunks = [...syncMsgTicketIds];
    const sourceMessages = [];
    const existingMsgIds = [];
    for (let i = 0; i < chunks.length; i += chunkSize) {
      const batch = chunks.slice(i, i + chunkSize);
      const idsList = batch.map(id => `'${id}'`).join(',');
      const msgs = await sourceDb.query(
        `SELECT * FROM messages WHERE ticket_id IN (${idsList}) ORDER BY createdAt`,
        { type: 'SELECT' }
      );
      sourceMessages.push(...msgs);
      const eids = await targetDb.query(
        `SELECT id FROM messages WHERE ticket_id IN (${idsList})`,
        { type: 'SELECT' }
      );
      existingMsgIds.push(...eids);
    }

    const existingMsgSet = new Set(existingMsgIds.map(r => r.id));
    const newMessages = sourceMessages.filter(m => !existingMsgSet.has(m.id));

    // Additional dedup: if content + ticket_id already exists in target, skip even if IDs differ
    const targetAllMsgs = await targetDb.query('SELECT ticket_id, content FROM messages', { type: 'SELECT' });
    const tgtContentKeys = new Set(targetAllMsgs.map(m => m.ticket_id + '||' + (m.content || '')));
    const dedupedMessages = newMessages.filter(m => {
      const key = m.ticket_id + '||' + (m.content || '');
      return !tgtContentKeys.has(key);
    });
    const skippedByContent = newMessages.length - dedupedMessages.length;
    if (skippedByContent > 0) {
      console.log(`  Skipped by content dedup: ${skippedByContent}`);
    }
    console.log(`New messages to sync: ${dedupedMessages.length}`);

    // ── Step 2a: Sync all referenced images ────────────────────────
    console.log('\n=== Step 2a: Sync all referenced images ===');

    // Extract image URLs from ALL sources: messages + ticket descriptions
    const allSourceMessages = await sourceDb.query('SELECT content, attachments FROM messages', { type: 'SELECT' });
    const allSourceTickets = await sourceDb.query('SELECT description FROM tickets', { type: 'SELECT' });
    const allUrls = extractFileUrls(allSourceMessages.concat(allSourceTickets));
    console.log(`  Unique image URLs referenced in source DB: ${allUrls.size}`);

    if (!fs.existsSync(TARGET_UPLOADS)) {
      fs.mkdirSync(TARGET_UPLOADS, { recursive: true });
    }

    const existingFiles = new Set(fs.readdirSync(TARGET_UPLOADS));
    let imgCopied = 0, imgSkipped = 0, imgMissing = 0;

    for (const url of allUrls) {
      const filename = path.basename(url);
      const srcFile = path.join(SOURCE_UPLOADS, filename);
      const dstFile = path.join(TARGET_UPLOADS, filename);

      if (existingFiles.has(filename)) {
        imgSkipped++;
        continue;
      }
      if (!fs.existsSync(srcFile)) {
        imgMissing++;
        continue;
      }
      try {
        fs.copyFileSync(srcFile, dstFile);
        imgCopied++;
      } catch (e) {
        console.error(`  ✗ Failed to copy ${filename}: ${e.message}`);
      }
    }
    console.log(`  Images: ${imgCopied} copied, ${imgSkipped} skipped, ${imgMissing} missing from source`);

    // Insert messages
    console.log('\n=== Step 2b: Insert messages ===');
    const msgColumns = ['id', 'ticket_id', 'sender_type', 'sender_id', 'sender_name', 'content', 'content_type', 'attachments', 'source_channel', 'visibility', 'createdAt'];
    let msgInserted = 0, msgErrors = 0;

    for (const msg of dedupedMessages) {
      const values = msgColumns.map(col => msg[col] === undefined ? null : msg[col]);
      const placeholders = msgColumns.map(() => '?').join(', ');
      const sql = `INSERT OR IGNORE INTO messages (${msgColumns.join(', ')}) VALUES (${placeholders})`;

      try {
        await targetDb.query(sql, { replacements: values, type: 'INSERT' });
        msgInserted++;
      } catch (err) {
        console.error(`  ✗ Failed to insert message ticket=${msg.ticket_id}: ${err.message}`);
        msgErrors++;
      }
    }
    console.log(`\nMessages synced: ${msgInserted} inserted, ${msgErrors} errors`);

    console.log(`\n=== Sync complete ===`);
    console.log(`Tickets: ${ticketInserted} new, ${ticketUpdated} updated`);
    console.log(`Messages: ${dedupedMessages.length} synced`);

  } catch (err) {
    console.error('Fatal error:', err);
    process.exit(1);
  } finally {
    await sourceDb.close();
    await targetDb.close();
  }
})();
