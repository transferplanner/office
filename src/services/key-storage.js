const STORAGE_PREFIX = "office.connection-key.";

export function createKeyStorage(storage) {
  const storageKey = (providerId) => `${STORAGE_PREFIX}${providerId}`;

  const getKey = (providerId) => {
    try {
      return storage.getItem(storageKey(providerId));
    } catch {
      return null;
    }
  };

  const setKey = (providerId, key) => {
    try {
      storage.setItem(storageKey(providerId), key);
      return true;
    } catch {
      return false;
    }
  };

  const removeKey = (providerId) => {
    try {
      storage.removeItem(storageKey(providerId));
      return true;
    } catch {
      return false;
    }
  };

  const listStoredProviders = (providerIds) => providerIds.filter((id) => Boolean(getKey(id)));

  return Object.freeze({ getKey, setKey, removeKey, listStoredProviders });
}
