export const service = import.meta.env.PUBLIC_AUTH_SERVICE?.replace(/\/$/, '') || '';
export const studioEnabled = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(service);
