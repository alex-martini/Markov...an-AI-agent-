import test from 'node:test';
import assert from 'node:assert/strict';
import {
  columnIndexToLetter,
  evaluateSheet,
  parseCellRef,
  parseCsvToSheet,
  sheetToCsv,
} from './spreadsheetEngine';

test('columnIndexToLetter maps column numbers to A1 letters', () => {
  assert.equal(columnIndexToLetter(0), 'A');
  assert.equal(columnIndexToLetter(25), 'Z');
  assert.equal(columnIndexToLetter(26), 'AA');
});

test('parseCellRef parses valid references and rejects invalid ones', () => {
  assert.deepEqual(parseCellRef('B3'), { row: 2, col: 1 });
  assert.deepEqual(parseCellRef('aa10'), { row: 9, col: 26 });
  assert.equal(parseCellRef('A0'), null);
  assert.equal(parseCellRef('123'), null);
});

test('evaluateSheet computes SUM, AVG, MIN, MAX, COUNT and arithmetic expressions', () => {
  const rows = [
    { cells: ['Solar Panel', '10', '25', '=B1*C1'] },
    { cells: ['Rain Sensor', '4', '40', '=B2*C2'] },
    { cells: ['Soil Probe', '6', '15', '=B3*C3'] },
    { cells: ['Total', '=SUM(B1:B3)', '=AVG(C1:C3)', '=SUM(D1:D3)'] },
    { cells: ['Spread', '=MIN(C1:C3)', '=MAX(C1:C3)', '=COUNT(D1:D3)'] },
  ];

  const evaluated = evaluateSheet(rows);
  assert.equal(evaluated[0][3].display, '250');
  assert.equal(evaluated[1][3].display, '160');
  assert.equal(evaluated[2][3].display, '90');
  assert.equal(evaluated[3][1].display, '20');
  assert.equal(evaluated[3][2].display, '26.67');
  assert.equal(evaluated[3][3].display, '500');
  assert.equal(evaluated[4][1].display, '15');
  assert.equal(evaluated[4][2].display, '40');
  assert.equal(evaluated[4][3].display, '3');
});

test('evaluateSheet catches circular references and division by zero', () => {
  const rows = [
    { cells: ['=B1+1', '=A1+1', '=10/0'] },
  ];
  const evaluated = evaluateSheet(rows);
  assert.equal(evaluated[0][0].display, '#CYCLE!');
  assert.equal(evaluated[0][1].display, '#CYCLE!');
  assert.equal(evaluated[0][2].display, '#DIV/0!');
});

test('sheetToCsv and parseCsvToSheet round-trip evaluated data cleanly', () => {
  const columns = ['Item', 'Qty', 'Total'];
  const rows = [{ cells: ['Bamboo, Sensor', '3', '=B1*12'] }];
  const csv = sheetToCsv(columns, rows);
  assert.equal(csv, 'Item,Qty,Total\n"Bamboo, Sensor",3,36');

  const parsed = parseCsvToSheet(csv);
  assert.deepEqual(parsed.columns, ['Item', 'Qty', 'Total']);
  assert.deepEqual(parsed.rows[0].cells, ['Bamboo, Sensor', '3', '36']);
});
