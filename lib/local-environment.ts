// Next inlines this public selector at build time. No runtime probing of other databases.
const mode = process.env.NEXT_PUBLIC_TTT_ENV;
if (mode && mode !== 'p00') throw new Error('NEXT_PUBLIC_TTT_ENV inválido. Use p00 ou remova a variável para a versão estável.');
export const experimental = mode === 'p00';
export const localName = (stable: string) => experimental ? 'ttt-p00.' + stable : stable;

// Only portable saves and histories receive the experimental transport envelope.
// The existing schema, validators, archives, checksums and on-disk record stay intact.
const header = '{"format":"ttt-p00-transfer-v1","payload":';
export const transferOverhead = experimental ? header.length + 1 : 0;
export const exportTransfer = (json: string) => experimental ? header + json + '}' : json;
export function importTransfer(text: string): string {
 if (!experimental) return text;
 const envelope = JSON.parse(text);
 if (envelope?.format !== 'ttt-p00-transfer-v1' || !envelope.payload)
  throw new Error('O laboratório P00 aceita somente cópias exportadas pelo P00. Preserve o arquivo original.');
 return JSON.stringify(envelope.payload);
}

// TTT LAB identity (visual only). The build id comes from the build pipeline; "local" when unset.
export const labBuild = process.env.NEXT_PUBLIC_TTT_BUILD || 'local';
export const labTitle = (title: string) => experimental ? 'TTT LAB · ' + title : title;
