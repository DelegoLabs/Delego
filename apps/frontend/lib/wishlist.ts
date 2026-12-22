/**
 * Saved-for-later products persisted in IndexedDB.
 */

export interface WishlistItem {
  merchantId: string;
  merchantName: string;
  payoutAddress: string;
  productId: string;
  title: string;
  priceStroops: string;
  assetCode?: "USDC" | "XLM" | "EURC";
  imageUrl?: string;
  savedAt: number;
}

export const WISHLIST_DB_NAME = "delego_wishlist_db";
export const WISHLIST_STORE_NAME = "wishlist_items";
const WISHLIST_DB_VERSION = 1;

function openWishlistDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported in this environment."));
      return;
    }

    let request: IDBOpenDBRequest;
    let blocked = false;
    try {
      request = indexedDB.open(WISHLIST_DB_NAME, WISHLIST_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(WISHLIST_STORE_NAME)) {
        request.result.createObjectStore(WISHLIST_STORE_NAME, {
          keyPath: ["merchantId", "productId"],
        });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) {
        db.close();
        return;
      }
      resolve(db);
    };
    request.onerror = () => {
      reject(
        request.error ?? new Error("Could not open the saved-items database.")
      );
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The saved-items database is blocked by another tab."));
    };
  });
}

function isWishlistItem(value: unknown): value is WishlistItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.merchantId === "string" &&
    typeof item.merchantName === "string" &&
    typeof item.payoutAddress === "string" &&
    typeof item.productId === "string" &&
    typeof item.title === "string" &&
    typeof item.priceStroops === "string" &&
    typeof item.savedAt === "number" &&
    (item.assetCode === undefined ||
      item.assetCode === "USDC" ||
      item.assetCode === "XLM" ||
      item.assetCode === "EURC") &&
    (item.imageUrl === undefined || typeof item.imageUrl === "string")
  );
}

export async function getWishlistItems(): Promise<WishlistItem[]> {
  const db = await openWishlistDb();
  try {
    return await new Promise<WishlistItem[]>((resolve, reject) => {
      const transaction = db.transaction(WISHLIST_STORE_NAME, "readonly");
      const request = transaction.objectStore(WISHLIST_STORE_NAME).getAll();
      request.onsuccess = () => {
        const items = (request.result as unknown[]).filter(isWishlistItem);
        resolve(items.sort((a, b) => b.savedAt - a.savedAt));
      };
      request.onerror = () => {
        reject(request.error ?? new Error("Could not read saved items."));
      };
    });
  } finally {
    db.close();
  }
}

export async function saveWishlistItem(item: WishlistItem): Promise<void> {
  const db = await openWishlistDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(WISHLIST_STORE_NAME, "readwrite");
      transaction.objectStore(WISHLIST_STORE_NAME).put(item);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        reject(transaction.error ?? new Error("Could not save this item."));
      };
      transaction.onabort = () => {
        reject(
          transaction.error ?? new Error("Saving this item was interrupted.")
        );
      };
    });
  } finally {
    db.close();
  }
}

export async function removeWishlistItem(
  merchantId: string,
  productId: string
): Promise<void> {
  const db = await openWishlistDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(WISHLIST_STORE_NAME, "readwrite");
      transaction
        .objectStore(WISHLIST_STORE_NAME)
        .delete([merchantId, productId]);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        reject(
          transaction.error ?? new Error("Could not remove this saved item.")
        );
      };
      transaction.onabort = () => {
        reject(
          transaction.error ??
            new Error("Removing this saved item was interrupted.")
        );
      };
    });
  } finally {
    db.close();
  }
}
