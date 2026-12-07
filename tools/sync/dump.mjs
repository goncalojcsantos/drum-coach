// node dump.mjs file.sng out.json  → {notes:[sec], drums:[sec], data(chart data for the app)}
import { readFileSync, writeFileSync } from 'fs';
import { parseChartFile, Chart } from '../../js/chart.js';
const buf = readFileSync(process.argv[2]);
const data = parseChartFile(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const title = data.title, format = data.format;
const c = new Chart(JSON.parse(JSON.stringify(data)));
writeFileSync(process.argv[3], JSON.stringify({ title, format, secs: c.notes.map(n => n.sec), pads: c.notes.map(n => n.pad), bars: c.bars.length, data }));
console.log(title, c.notes.length, 'notes, first', c.notes[0]?.sec.toFixed(3), 'last', c.notes.at(-1)?.sec.toFixed(3));
