// Prints on a small Bluetooth receipt printer from Chrome on Android or a computer (Web Bluetooth).
// Most cheap 58 mm printers take ESC/POS bytes on one of these services.
const SERVICES = [0x18f0, 0xff00, 0xffe0, 0xfee7, 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];
let chosen: { device: any; ch: any } | null = null; // { device, ch }

export const canPrint = (): boolean => typeof navigator !== 'undefined' && !!(navigator as any).bluetooth && window.isSecureContext;

async function writable(device: any): Promise<any> {
  const gatt = device.gatt.connected ? device.gatt : await device.gatt.connect();
  for (const svc of await gatt.getPrimaryServices()) {
    for (const ch of await svc.getCharacteristics()) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) return ch;
    }
  }
  throw new Error('no-write');
}

/** Sends the bytes; asks the person to pick the printer the first time. */
export async function printBytes(bytes: Uint8Array): Promise<void> {
  if (!canPrint()) throw new Error('no-bluetooth');
  if (!chosen || !chosen.device.gatt.connected) {
    const device = chosen?.device || await (navigator as any).bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
    chosen = { device, ch: await writable(device) };
  }
  const { ch } = chosen;
  // Small pieces: many printers only take 20 bytes at a time.
  for (let i = 0; i < bytes.length; i += 20) {
    const part = bytes.slice(i, i + 20);
    if (ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse) await ch.writeValueWithoutResponse(part);
    else await ch.writeValue(part);
  }
}
