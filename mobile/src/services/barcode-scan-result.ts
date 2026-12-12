let scannedInventoryId: string | null = null;

export function setScannedInventoryId(id: string) {
  scannedInventoryId = id;
}

export function getScannedInventoryId(): string | null {
  const id = scannedInventoryId;
  scannedInventoryId = null;

  return id;
}
