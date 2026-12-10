import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import type { CooperativeArtifact, SheetRow } from '../../types/agent';
import {
  columnIndexToLetter,
  evaluateSheet,
  parseCsvToSheet,
  sheetToCsv,
} from '../../utils/spreadsheetEngine';

interface SpreadsheetStudioProps {
  artifact: CooperativeArtifact;
  onChange: (updated: CooperativeArtifact) => void;
}

export const SpreadsheetStudio: React.FC<SpreadsheetStudioProps> = ({
  artifact,
  onChange,
}) => {
  const columns = artifact.sheetColumns ?? ['Column A', 'Column B', 'Column C'];
  const rows: SheetRow[] = artifact.sheetRows ?? [{ cells: ['', '', ''] }];

  const [selected, setSelected] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const evaluated = useMemo(() => evaluateSheet(rows), [rows]);

  const activeRaw = rows[selected.row]?.cells[selected.col] ?? '';
  const activeEval = evaluated[selected.row]?.[selected.col];
  const activeRefLabel = `${columnIndexToLetter(selected.col)}${selected.row + 1}`;

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    const nextRows = rows.map((r, rI) => {
      if (rI !== rowIdx) return r;
      const nextCells = [...r.cells];
      while (nextCells.length < columns.length) nextCells.push('');
      nextCells[colIdx] = value;
      return { cells: nextCells };
    });
    onChange({ ...artifact, sheetRows: nextRows });
  };

  const updateColumnName = (colIdx: number, name: string) => {
    const nextCols = columns.map((c, idx) => (idx === colIdx ? name : c));
    onChange({ ...artifact, sheetColumns: nextCols });
  };

  const addRow = () => {
    if (rows.length >= 100) return;
    const emptyRow: SheetRow = {
      cells: Array.from({ length: columns.length }, () => ''),
    };
    onChange({ ...artifact, sheetRows: [...rows, emptyRow] });
  };

  const addColumn = () => {
    if (columns.length >= 20) return;
    const nextColName = `Column ${columnIndexToLetter(columns.length)}`;
    const nextCols = [...columns, nextColName];
    const nextRows = rows.map((r) => ({ cells: [...r.cells, ''] }));
    onChange({ ...artifact, sheetColumns: nextCols, sheetRows: nextRows });
  };

  const handleExportCsv = () => {
    const csv = sheetToCsv(columns, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvToSheet(text);
    onChange({
      ...artifact,
      sheetColumns: parsed.columns,
      sheetRows: parsed.rows,
    });
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#4A5A50] dark:text-[#A9B9AE]">
          <span className="tabular-nums">{rows.length} rows</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{columns.length} columns</span>
          <span aria-hidden="true">·</span>
          <span>Supports =SUM, =AVG, =MIN, =MAX, =COUNT</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRow}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Row</span>
          </button>
          <button
            type="button"
            onClick={addColumn}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Column</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleImportCsv(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] text-xs font-medium text-[#17201B] dark:text-[#EDF2EE] hover:bg-[#EEF1EC] dark:hover:bg-[#1C2821] flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1B5E43] hover:bg-[#154A35] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-[#FAFBF9] dark:bg-[#0D1310]">
        <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EEF1EC] dark:bg-[#1A241E] text-[#1B5E43] dark:text-[#7FD4AD] tabular-nums shrink-0">
          {activeRefLabel}
        </span>
        <label htmlFor="spreadsheet-formula-bar" className="sr-only">
          Formula or value for cell {activeRefLabel}
        </label>
        <input
          id="spreadsheet-formula-bar"
          type="text"
          value={activeRaw}
          onChange={(e) => updateCell(selected.row, selected.col, e.target.value)}
          placeholder="Enter value or formula (e.g. =SUM(B1:B4))"
          className="flex-1 bg-transparent font-mono text-xs text-[#17201B] dark:text-[#EDF2EE] focus:outline-none"
        />
        {activeEval && activeEval.isFormula && (
          <span className="font-mono text-xs text-[#4A5A50] dark:text-[#A9B9AE] tabular-nums shrink-0">
            = {activeEval.display}
          </span>
        )}
      </div>

      {/* Interactive Table */}
      <div className="overflow-x-auto rounded-xl border border-[#DCE2D9] dark:border-[#2A3A30] bg-white dark:bg-[#141D18]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#EEF1EC] dark:bg-[#19231D] border-b border-[#DCE2D9] dark:border-[#2A3A30]">
              <th className="w-10 px-2 py-2 text-center font-mono text-[11px] font-medium text-[#5B6B61] dark:text-[#8E9F94] border-r border-[#DCE2D9] dark:border-[#2A3A30]">
                #
              </th>
              {columns.map((col, colIdx) => (
                <th
                  key={colIdx}
                  className="min-w-[120px] px-2 py-1.5 border-r last:border-r-0 border-[#DCE2D9] dark:border-[#2A3A30]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-[#5B6B61] dark:text-[#8E9F94]">
                      {columnIndexToLetter(colIdx)}
                    </span>
                    <input
                      aria-label={`Column ${columnIndexToLetter(colIdx)} header`}
                      type="text"
                      value={col}
                      onChange={(e) => updateColumnName(colIdx, e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-[#17201B] dark:text-[#EDF2EE] focus:outline-none"
                    />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className="border-b last:border-b-0 border-[#EEF1EC] dark:border-[#1E2B23] hover:bg-[#FAFBF9] dark:hover:bg-[#17211B]"
              >
                <td className="px-2 py-2 text-center font-mono text-[11px] text-[#5B6B61] dark:text-[#8E9F94] bg-[#FAFBF9] dark:bg-[#111915] border-r border-[#DCE2D9] dark:border-[#2A3A30] tabular-nums">
                  {rowIdx + 1}
                </td>
                {columns.map((_, colIdx) => {
                  const isFocused = selected.row === rowIdx && selected.col === colIdx;
                  const cellEval = evaluated[rowIdx]?.[colIdx];
                  const rawVal = row.cells[colIdx] ?? '';
                  const isNumeric = cellEval?.numericValue !== null && !cellEval?.isError;

                  return (
                    <td
                      key={colIdx}
                      className={`p-0 border-r last:border-r-0 border-[#EEF1EC] dark:border-[#1E2B23] ${
                        isFocused ? 'ring-2 ring-inset ring-[#1B5E43]' : ''
                      }`}
                    >
                      <input
                        aria-label={`Cell ${columnIndexToLetter(colIdx)}${rowIdx + 1}`}
                        type="text"
                        value={isFocused ? rawVal : (cellEval?.display ?? rawVal)}
                        onFocus={() => setSelected({ row: rowIdx, col: colIdx })}
                        onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                        className={`w-full min-h-[40px] px-3 py-2 bg-transparent text-xs focus:outline-none ${
                          isNumeric ? 'text-right font-mono tabular-nums' : 'text-left'
                        } ${
                          cellEval?.isError
                            ? 'text-[#DC2626] font-mono font-medium'
                            : cellEval?.isFormula
                              ? 'text-[#1B5E43] dark:text-[#7FD4AD] font-medium'
                              : 'text-[#17201B] dark:text-[#EDF2EE]'
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
