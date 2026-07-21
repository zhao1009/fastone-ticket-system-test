#!/usr/bin/env node

const { sequelize, Ticket, Message, TicketAttachment } = require('../src/models');
const attachmentService = require('../src/services/attachmentService');

(async () => {
  try {
    await sequelize.sync();
    const indexed = await attachmentService.rebuildAllAttachments({
      TicketAttachment,
      Ticket,
      Message
    });
    const rows = await TicketAttachment.count();
    console.log(JSON.stringify({ indexedReferences: indexed, attachmentRows: rows }, null, 2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
})();
