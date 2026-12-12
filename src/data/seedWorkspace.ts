import type {
  AgentMessage,
  CooperativeArtifact,
  DataSource,
  LearnedMemory,
} from '../types/agent';

const BASE_TIME = 1796919000000;

export function createSeedSources(ownerId: string): DataSource[] {
  return [
    {
      id: 'src_watershed_csv',
      ownerId,
      title: 'Watershed & Solar Telemetry',
      kind: 'csv',
      summary:
        'Field measurements across four ecological zones tracking soil moisture, solar irradiance yield, and canopy density.',
      content: [
        'Zone,MoisturePct,SolarKWh,CanopyPct,Sensors',
        'Cedar Ridge,44,18.6,72,6',
        'Meadow Basin,39,24.2,38,8',
        'River Terrace,52,15.8,81,5',
        'Sunlit Slope,31,27.4,24,7',
      ].join('\n'),
      learnedCount: 2,
      createdAtMs: BASE_TIME,
      updatedAtMs: BASE_TIME,
    },
    {
      id: 'src_coop_rules',
      ownerId,
      title: 'Personal Engineering & Workflow Rules',
      kind: 'note',
      summary:
        'Preferred coding conventions, spreadsheet calculation standards, and cooperative checkpoint habits.',
      content: [
        '- Always write pure TypeScript functions with zero side effects for data transformations.',
        '- Prefer mobile-first layouts with touch targets at least 44px tall.',
        '- Every financial or telemetry spreadsheet should include total (=SUM) and mean (=AVG) summary rows.',
        '- Pause for human confirmation before any external export step in a workflow.',
      ].join('\n'),
      learnedCount: 2,
      createdAtMs: BASE_TIME + 1000,
      updatedAtMs: BASE_TIME + 1000,
    },
    {
      id: 'src_phyllotaxis_notes',
      ownerId,
      title: 'Phyllotaxis & Natural Motion Ratios',
      kind: 'markdown',
      summary:
        'Geometric constants for golden-angle botanical growth animations (137.508 degrees) and calm easing.',
      content: [
        '# Natural Motion Parameters',
        '- Golden divergence angle: 137.508 degrees (pi * (3 - sqrt(5)))',
        '- Preferred botanical palette: deep sage (#1B5E43), lichen (#6E8F7B), antique brass (#A16207)',
        '- Keep motion calm and rhythmic; avoid jarring strobe flashes.',
      ].join('\n'),
      learnedCount: 1,
      createdAtMs: BASE_TIME + 2000,
      updatedAtMs: BASE_TIME + 2000,
    },
  ];
}

export function createSeedMemories(ownerId: string): LearnedMemory[] {
  return [
    {
      id: 'mem_watershed_schema',
      ownerId,
      sourceId: 'src_watershed_csv',
      category: 'schema',
      fact: 'Watershed & Solar Telemetry tracks Zone, MoisturePct, SolarKWh, CanopyPct, and Sensors across 4 zones.',
      confidence: 0.96,
      createdAtMs: BASE_TIME,
      updatedAtMs: BASE_TIME,
    },
    {
      id: 'mem_solar_inverse',
      ownerId,
      sourceId: 'src_watershed_csv',
      category: 'pattern',
      fact: 'Lower canopy cover correlates with higher SolarKWh yield (Sunlit Slope reaches 27.4 kWh at 24% canopy).',
      confidence: 0.91,
      createdAtMs: BASE_TIME + 500,
      updatedAtMs: BASE_TIME + 500,
    },
    {
      id: 'mem_ts_purity',
      ownerId,
      sourceId: 'src_coop_rules',
      category: 'preference',
      fact: 'Use pure TypeScript functions for data transformations and keep mobile touch targets >= 44px.',
      confidence: 0.95,
      createdAtMs: BASE_TIME + 1000,
      updatedAtMs: BASE_TIME + 1000,
    },
    {
      id: 'mem_sheet_totals',
      ownerId,
      sourceId: 'src_coop_rules',
      category: 'formula',
      fact: 'Spreadsheets should include =SUM and =AVG summary rows for numeric telemetry columns.',
      confidence: 0.93,
      createdAtMs: BASE_TIME + 1500,
      updatedAtMs: BASE_TIME + 1500,
    },
    {
      id: 'mem_golden_angle',
      ownerId,
      sourceId: 'src_phyllotaxis_notes',
      category: 'principle',
      fact: 'Botanical spiral animations follow the golden angle (137.508°) with deep sage and mineral brass palettes.',
      confidence: 0.94,
      createdAtMs: BASE_TIME + 2000,
      updatedAtMs: BASE_TIME + 2000,
    },
  ];
}

export function createSeedArtifacts(ownerId: string): CooperativeArtifact[] {
  return [
    {
      id: 'art_sheet_watershed',
      ownerId,
      title: 'Watershed & Solar Yield Ledger',
      kind: 'spreadsheet',
      summary: 'Live formula ledger derived from your collected Watershed & Solar Telemetry dataset.',
      sheetColumns: ['Zone', 'Moisture %', 'Solar kWh', 'Sensors', 'Est. Yield (kWh)'],
      sheetRows: [
        { cells: ['Cedar Ridge', '44', '18.6', '6', '=C1*D1'] },
        { cells: ['Meadow Basin', '39', '24.2', '8', '=C2*D2'] },
        { cells: ['River Terrace', '52', '15.8', '5', '=C3*D3'] },
        { cells: ['Sunlit Slope', '31', '27.4', '7', '=C4*D4'] },
        { cells: ['Average', '=AVG(B1:B4)', '=AVG(C1:C4)', '=AVG(D1:D4)', '=AVG(E1:E4)'] },
        { cells: ['Total', '-', '=SUM(C1:C4)', '=SUM(D1:D4)', '=SUM(E1:E4)'] },
      ],
      createdAtMs: BASE_TIME,
      updatedAtMs: BASE_TIME,
    },
    {
      id: 'art_code_analyzer',
      ownerId,
      title: 'Solar-Canopy Balance Module',
      kind: 'code',
      summary: 'Interactive HTML/JS module computing solar efficiency against canopy shade from your data.',
      language: 'html',
      codeText: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: system-ui, sans-serif; background: #F7F8F5; color: #17201B; padding: 20px; margin: 0; }
    h2 { font-size: 18px; margin: 0 0 12px; color: #1B5E43; }
    .row { display: flex; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid #DCE2D9; font-variant-numeric: tabular-nums; }
    .bar-wrap { height: 6px; background: #E4E9E1; border-radius: 999px; margin-top: 6px; overflow: hidden; }
    .bar { height: 100%; background: #1B5E43; }
  </style>
</head>
<body>
  <h2>Zone Efficiency Index</h2>
  <div id="list"></div>
  <script>
    const zones = [
      { name: "Cedar Ridge", moisture: 44, solar: 18.6, canopy: 72 },
      { name: "Meadow Basin", moisture: 39, solar: 24.2, canopy: 38 },
      { name: "River Terrace", moisture: 52, solar: 15.8, canopy: 81 },
      { name: "Sunlit Slope", moisture: 31, solar: 27.4, canopy: 24 }
    ];
    const root = document.getElementById("list");
    zones.forEach((z) => {
      const score = ((z.solar * 1.4) + (z.moisture * 0.5)).toFixed(1);
      const item = document.createElement("div");
      item.innerHTML = '<div class="row"><strong>' + z.name + '</strong><span>' + score + ' idx</span></div>' +
        '<div class="bar-wrap"><div class="bar" style="width:' + Math.min(100, Number(score)) + '%"></div></div>';
      root.appendChild(item);
    });
  </script>
</body>
</html>`,
      createdAtMs: BASE_TIME + 1000,
      updatedAtMs: BASE_TIME + 1000,
    },
    {
      id: 'art_workflow_pipeline',
      ownerId,
      title: 'Telemetry Synthesis Pipeline',
      kind: 'workflow',
      summary: 'Cooperative 4-stage workflow with a human checkpoint before final CSV export.',
      workflowSteps: [
        {
          id: 'wf_1',
          title: 'Ingest Field CSV Records',
          description: 'Parse Watershed & Solar Telemetry zones and validate numeric bounds.',
          operation: 'ingest',
          status: 'completed',
          requiresApproval: false,
          outputPreview: '4 ecological zones validated (0 missing cells).',
        },
        {
          id: 'wf_2',
          title: 'Normalize Moisture & Canopy Ratios',
          description: 'Standardize percentage columns and flag zones below 35% moisture.',
          operation: 'transform',
          status: 'ready',
          requiresApproval: false,
          outputPreview: 'Ready to flag Sunlit Slope (31% moisture).',
        },
        {
          id: 'wf_3',
          title: 'Recompute Ledger Formulas',
          description: 'Apply =SUM and =AVG aggregates across sensor yield columns.',
          operation: 'compute',
          status: 'ready',
          requiresApproval: false,
        },
        {
          id: 'wf_4',
          title: 'Approve & Export Field Report',
          description: 'Review summary ledger and export clean CSV for team archive.',
          operation: 'export',
          status: 'ready',
          requiresApproval: true,
        },
      ],
      createdAtMs: BASE_TIME + 2000,
      updatedAtMs: BASE_TIME + 2000,
    },
    {
      id: 'art_anim_phyllotaxis',
      ownerId,
      title: 'Phyllotaxis Golden Spiral',
      kind: 'animation',
      summary: 'Interactive generative motion study following the 137.508° botanical divergence angle.',
      animationConfig: {
        preset: 'phyllotaxis',
        speed: 1.1,
        density: 140,
        amplitude: 0.75,
        palette: 'sage',
        caption: 'Fibonacci spiral seeds breathing with harmonic phase modulation.',
      },
      createdAtMs: BASE_TIME + 3000,
      updatedAtMs: BASE_TIME + 3000,
    },
  ];
}

export function createSeedMessages(_ownerId: string): AgentMessage[] {
  return [];
}

export function createSeedWorkplaces(ownerId: string) {
  return [
    {
      id: 'wp_core_engineering',
      ownerId,
      name: 'Core Engineering',
      description: 'Architecture decisions, API design, and repository walkthroughs.',
      accent: 'ocean' as const,
      linkedRepos: [],
      chatCount: 0,
      createdAtMs: BASE_TIME,
      updatedAtMs: BASE_TIME,
    },
    {
      id: 'wp_research_studio',
      ownerId,
      name: 'Research & Repos',
      description: 'Saved explorations, code audits, and technical notes.',
      accent: 'indigo' as const,
      linkedRepos: [],
      chatCount: 0,
      createdAtMs: BASE_TIME + 1000,
      updatedAtMs: BASE_TIME + 1000,
    },
  ];
}

