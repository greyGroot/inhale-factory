import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [candidate, exportName] = process.argv.slice(2);
const implementation = (await import(pathToFileURL(candidate).href))[exportName];
if (typeof implementation !== 'function') throw new Error(`Missing export ${exportName}`);

const args = JSON.parse(readFileSync(0, 'utf8'));
const specialNumbers = { NaN, Infinity, '-Infinity': -Infinity };
const decode = (value) => value && Object.hasOwn(value, '$number') ? specialNumbers[value.$number] : value;
const actual = [];
for (const values of args) {
  try {
    actual.push({ value: await implementation(...values.map(decode)) });
  } catch (error) {
    actual.push({ error: error?.constructor?.name ?? 'ThrownValue' });
  }
}
process.stdout.write(JSON.stringify(actual));
