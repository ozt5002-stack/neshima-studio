'use strict';
const { createApp } = require('./app');

const PORT = Number(process.env.PORT || 3000);
const HOST = '127.0.0.1'; // local only (architecture §6)

createApp().listen(PORT, HOST, () => {
  console.log(`Neshima studio running at http://${HOST}:${PORT}`);
});
