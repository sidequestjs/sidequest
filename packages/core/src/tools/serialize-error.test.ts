import { serializeError } from "./serialize-error";

describe("serializeError", () => {
  it("should leave out properties that can't be cloned or converted to JSON", () => {
    const request: Record<string, unknown> = {};
    request.self = request;
    const error = Object.assign(new Error("Request failed with status code 404"), {
      status: 404,
      config: { url: "/users", validateStatus: () => false },
      response: new Response(),
      request,
      id: 10n,
    });

    const result = structuredClone(serializeError(error));

    expect(JSON.parse(JSON.stringify(result))).toEqual({
      name: "Error",
      message: "Request failed with status code 404",
      stack: error.stack,
      status: 404,
    });
  });

  it("should serialize nested errors", () => {
    const refused = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    const error = new TypeError("fetch failed", { cause: new AggregateError([refused], "all failed") });

    const result = JSON.parse(JSON.stringify(serializeError(error))) as unknown;

    expect(result).toMatchObject({
      name: "TypeError",
      message: "fetch failed",
      cause: {
        name: "AggregateError",
        message: "all failed",
        errors: [{ message: "connect ECONNREFUSED", code: "ECONNREFUSED" }],
      },
    });
  });

  it("should handle an error that is its own cause", () => {
    const error = new Error("loop");
    error.cause = new Error("inner", { cause: error });

    const result = serializeError(error);

    expect(result.cause).toMatchObject({ message: "inner" });
    expect(result.cause).not.toHaveProperty("cause");
  });
});
