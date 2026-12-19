import { printAsync } from 'expo-print';

export async function printBlueprint(_mapRef, _data, paper) {
  const sheet = '#milkbee-print-blueprint';
  const printStyle = document.createElement('style');
  printStyle.textContent = `
    @page { size: ${paper.toLowerCase()}; margin: 10mm; }
    @media print {
      html, body { height: auto !important; overflow: visible !important; }
      body *:not(${sheet}, ${sheet} *, :has(${sheet})) { display: none !important; }
      body :has(${sheet}) { display: block !important; position: static !important; height: auto !important;
        overflow: visible !important; padding: 0 !important; }
      ${sheet} { max-width: none !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      ${sheet} [data-testid="milkbee-print-stop"] { break-inside: avoid; }
    }`;
  document.head.append(printStyle);
  try {
    await printAsync();
  } finally {
    printStyle.remove();
  }
}
