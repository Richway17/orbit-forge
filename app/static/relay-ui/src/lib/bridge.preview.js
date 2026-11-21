export function invoke() {
  return Promise.resolve({});
}

export const router = { open() {} };
export const view = { getContext: async () => ({}) };

export function openIssue() {}

export function asError() {
  return null;
}
