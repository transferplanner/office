// 제공자 세 곳의 도구 호출 형식이 서로 다르다. 그 차이를 여기서만 다룬다.

function hasParameters(tool) {
  return Object.keys(tool.parameters?.properties ?? {}).length > 0;
}

export function encodeTools(providerId, tools) {
  if (!Array.isArray(tools) || tools.length === 0) return null;

  if (providerId === "openai") {
    return {
      tools: tools.map((tool) => ({
        type: "function",
        function: { name: tool.name, description: tool.description, parameters: tool.parameters },
      })),
    };
  }
  if (providerId === "anthropic") {
    return {
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      })),
    };
  }
  if (providerId === "google") {
    return {
      tools: [{
        functionDeclarations: tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          ...(hasParameters(tool) ? { parameters: tool.parameters } : {}),
        })),
      }],
    };
  }
  throw new Error(`도구를 지원하지 않는 제공자입니다: ${providerId}`);
}

function parseArguments(raw) {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw !== "string" || raw.trim().length === 0) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// 모델이 부른 도구를 하나의 모양으로 뽑아낸다.
export function decodeToolCalls(providerId, payload) {
  if (providerId === "openai") {
    return (payload?.choices?.[0]?.message?.tool_calls ?? []).map((call) => ({
      id: call.id,
      name: call.function?.name ?? "",
      args: parseArguments(call.function?.arguments),
    }));
  }
  if (providerId === "anthropic") {
    return (payload?.content ?? [])
      .filter((block) => block.type === "tool_use")
      .map((block) => ({ id: block.id, name: block.name, args: block.input ?? {} }));
  }
  if (providerId === "google") {
    return (payload?.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => part.functionCall)
      .map((part, index) => ({
        id: `${part.functionCall.name}-${index}`,
        name: part.functionCall.name,
        args: part.functionCall.args ?? {},
      }));
  }
  return [];
}

// 모델이 도구를 부른 그 발언을 대화 기록에 그대로 남긴다.
export function encodeAssistantTurn(providerId, payload, calls) {
  if (providerId === "openai") {
    return [{
      role: "assistant",
      content: payload?.choices?.[0]?.message?.content ?? null,
      tool_calls: payload?.choices?.[0]?.message?.tool_calls ?? [],
    }];
  }
  if (providerId === "anthropic") {
    return [{ role: "assistant", content: payload?.content ?? [] }];
  }
  if (providerId === "google") {
    return [{
      role: "model",
      parts: calls.map(({ name, args }) => ({ functionCall: { name, args } })),
    }];
  }
  return [];
}

export function encodeToolResults(providerId, results) {
  if (providerId === "openai") {
    return results.map(({ id, output }) => ({ role: "tool", tool_call_id: id, content: output }));
  }
  if (providerId === "anthropic") {
    return [{
      role: "user",
      content: results.map(({ id, output, failed }) => ({
        type: "tool_result",
        tool_use_id: id,
        content: output,
        ...(failed ? { is_error: true } : {}),
      })),
    }];
  }
  if (providerId === "google") {
    return [{
      role: "user",
      parts: results.map(({ name, output }) => ({
        functionResponse: { name, response: { result: output } },
      })),
    }];
  }
  return [];
}

export function supportsTools(providerId) {
  return ["openai", "anthropic", "google"].includes(providerId);
}
