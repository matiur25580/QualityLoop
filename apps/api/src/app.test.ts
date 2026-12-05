import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";
describe("QualityLoop API foundation", () => {
  it("exposes service metadata", async () => { const response = await request(app).get("/"); expect(response.status).toBe(200); expect(response.body.name).toBe("QualityLoop API"); });
  it("exposes liveness without requiring the database", async () => { const response = await request(app).get("/api/health/live"); expect(response.status).toBe(200); expect(response.body.status).toBe("alive"); });
  it("returns a consistent not-found response", async () => { const response = await request(app).get("/missing-route"); expect(response.status).toBe(404); expect(response.body.error.code).toBe("ROUTE_NOT_FOUND"); });
});
