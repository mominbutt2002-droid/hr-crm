import { afterEach, describe, expect, it } from "vitest";
import { agentAuth } from "./auth";

const KEY = "test-key-0123456789abcdef";
const req = (auth?: string) =>
  new Request("http://localhost/api/agent/late_today", {
    method: "POST",
    headers: auth ? { authorization: auth } : {},
  });

describe("ключ агента (MCP_TOKEN)", () => {
  const saved = process.env.MCP_TOKEN;
  afterEach(() => {
    process.env.MCP_TOKEN = saved;
  });

  it("ключ на сайте не задан — не пускаем никого, даже с ключом", () => {
    process.env.MCP_TOKEN = "";
    expect(agentAuth(req())).toBe("notConfigured");
    expect(agentAuth(req(`Bearer ${KEY}`))).toBe("notConfigured");
  });
  it("слишком короткий ключ считается незаданным", () => {
    process.env.MCP_TOKEN = "short";
    expect(agentAuth(req("Bearer short"))).toBe("notConfigured");
  });
  it("без ключа, с чужим ключом или без Bearer — отказ", () => {
    process.env.MCP_TOKEN = KEY;
    expect(agentAuth(req())).toBe("denied");
    expect(agentAuth(req("Bearer wrong-key-0123456789"))).toBe("denied");
    expect(agentAuth(req(KEY))).toBe("denied");
    expect(agentAuth(req(`Bearer ${KEY}x`))).toBe("denied");
  });
  it("правильный ключ — пускаем", () => {
    process.env.MCP_TOKEN = KEY;
    expect(agentAuth(req(`Bearer ${KEY}`))).toBe("ok");
    expect(agentAuth(req(`bearer ${KEY}`))).toBe("ok");
  });
});
