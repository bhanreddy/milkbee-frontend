import { printAsync } from 'expo-print';
import { captureRef } from 'react-native-view-shot';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
// Print renders HTML in 72 dpi points, with US Letter defaults unless dimensions are supplied.
const paperSizes = new Map([
  ['A4 Landscape', [842, 595]],
  ['A4 Portrait', [595, 842]],
  ['A3 Landscape', [1191, 842]]
]);

export async function printBlueprint(mapRef, data, paper) {
  if (!paperSizes.has(paper) || !data?.blueprintMeta) throw new Error('Invalid dispatch sheet.');
  const [width, height] = paperSizes.get(paper);
  // Wait for the modal to lay out. The directory is usable even if the OS cannot capture the map.
  await new Promise(resolve => requestAnimationFrame(() => resolve()));
  let map;
  try {
    if (mapRef?.current) map = await captureRef(mapRef.current, { format: 'png', result: 'base64' });
  } catch {
    map = null;
  }
  const rows = (data.customerList || []).map(stop => {
    const cells = [stop.sequence, [stop.name, stop.address, stop.landmark, stop.van].filter(Boolean).join(' · '),
      [stop.product, stop.notes].filter(Boolean).join(' · '), stop.quantity, stop.paymentStatus, ''];
    return '<tr>' + cells.map(cell => '<td>' + escape(cell) + '</td>').join('') + '</tr>';
  }).join('');
  await printAsync({
    width, height,
    orientation: paper.endsWith('Portrait') ? 'portrait' : 'landscape',
    html: `<!doctype html><meta charset="utf-8"><style>
      @page { size: ${paper.toLowerCase()}; margin: 12mm }
      body { font-family: sans-serif; color: #172838 }
      img { width: 100%; max-height: 115mm; object-fit: contain; break-inside: avoid }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 12px }
      thead { display: table-header-group }
      tr { break-inside: avoid; page-break-inside: avoid }
      th, td { overflow-wrap: anywhere; word-break: break-word }
      th:first-child { width: 5% }
      th:nth-child(2) { width: 28% }
      th:nth-child(3) { width: 22% }
      th, td { text-align: left; padding: 6px; border: 1px solid #aaa }
      td:last-child { width: 13% }
    </style><h1>MilkBee dispatch blueprint</h1>
    <p>Dispatch date ${escape(data.blueprintMeta.targetDate)} · Depot ${escape(data.blueprintMeta.depot)}</p>
    ${map ? `<img alt="Dispatch map" src="data:image/png;base64,${map}">` : '<p>Map unavailable. Use the delivery addresses below.</p>'}
    <table><thead><tr><th>#</th><th>Recipient and address</th><th>Milk</th><th>Quantity</th>
    <th>Payment</th><th>Sign-off</th></tr></thead><tbody>${rows}</tbody></table>`
  });
}
