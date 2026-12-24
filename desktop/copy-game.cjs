// Puts a fresh copy of the web game next to the desktop shell.
const fs = require('fs'), path = require('path'), to = path.join(__dirname, 'app');
fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(path.join(__dirname, '../game'), to, { recursive: true }); console.log('Game copied to', to);
