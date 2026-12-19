import { printAsync } from 'expo-print';
import { captureRef } from 'react-native-view-shot';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => entities[character]);

export async function printBlueprint(mapRef, data, paper) {
  const map = await captureRef(mapRef, { format: 'png', result: 'base64' });
  const rows = (data.customerList || []).map(stop => {
    const cells = [stop.sequence, stop.name + ' · ' + (stop.address || ''), stop.product, stop.quantity, stop.paymentStatus, ''];
    return '<tr>' + cells.map(cell => '<td>' + escape(cell) + '</td>').join('') + '</tr>';
  }).join('');
  await printAsync({
    orientation: paper.endsWith('Portrait') ? 'portrait' : 'landscape',
    html: `<!doctype html><meta charset="utf-8"><style>
      @page { size: ${paper.toLowerCase()}; margin: 12mm }
      body { font-family: sans-serif; color: #172838 }
      img { width: 100%; max-height: 115mm; object-fit: contain; break-inside: avoid }
      table { width: 100%; border-collapse: collapse }
      tr { break-inside: avoid }
      th, td { text-align: left; padding: 6px; border: 1px solid #aaa }
      td:last-child { width: 13% }
    </style><h1>MilkBee dispatch blueprint</h1>
    <p>Dispatch date ${escape(data.blueprintMeta.targetDate)} · Depot ${escape(data.blueprintMeta.depot)}</p>
    <img alt="Dispatch map" src="data:image/png;base64,${map}">
    <table><thead><tr><th>#</th><th>Recipient and address</th><th>Milk</th><th>Quantity</th>
    <th>Payment</th><th>Sign-off</th></tr></thead><tbody>${rows}</tbody></table>`
  });
}
