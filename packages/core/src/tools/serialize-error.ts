import { ErrorData } from "../schema/error-data";

/**
 * Generate serializable errors.
 * Error objects are not fully serializable by default because their fields are not enumerable.
 * For example:
 *   const err = new Error("my error");
 *   const foo = { ...err };        // foo is {}
 *   JSON.stringify(err);           // returns '{}'
 * This function extracts all own properties, making the error serializable for logs and transport.
 * Properties that can't be cloned or converted to JSON (e.g. an HTTP request or response) are left out.
 * @param err The error object to serialize.
 * @returns A serializable error data object.
 */
export function serializeError(err: Error): ErrorData {
  return toPlainError(err, []);
}

function toPlainError(err: Error, parents: Error[]): ErrorData {
  const path = [...parents, err];
  const plain = {
    name: err.name,
    message: err.message,
    stack: err.stack,
    ...Object.getOwnPropertyNames(err)
      .filter((k) => !["name", "message", "stack"].includes(k))
      .reduce((acc, k) => {
        const value = toJsonValue(err[k], path);
        if (value !== undefined) acc[k] = value;
        return acc;
      }, {}),
  };
  return plain;
}

function toJsonValue(value: unknown, path: Error[]): unknown {
  try {
    // Throws if the value has functions or live objects, which can't be sent out of the worker thread.
    structuredClone(value);
    const json = JSON.stringify(value, (_, nested: unknown) => {
      if (!(nested instanceof Error)) return nested;
      return path.includes(nested) ? undefined : toPlainError(nested, path);
    }) as string | undefined;
    return json === undefined ? undefined : JSON.parse(json);
  } catch {
    return undefined;
  }
}
