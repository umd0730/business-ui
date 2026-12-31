// カタログのスキーマで使っている範囲だけを調べる。検査のためだけの依存は足さない
import assert from "node:assert/strict"

export function validate(schema, value, at = "$") {
  if ("const" in schema) assert.equal(value, schema.const, at)
  if (schema.enum) assert.ok(schema.enum.includes(value), `${at}: ${value}`)
  const type = value === null ? "null" : Array.isArray(value) ? "array" : typeof value
  if (schema.type) assert.ok([schema.type].flat().includes(type), `${at} の型: ${type}`)
  if (schema.pattern && type === "string") assert.match(value, new RegExp(schema.pattern), at)
  if (schema.minLength && type === "string") assert.ok(value.length >= schema.minLength, `${at} が短い`)
  if (schema.minItems && type === "array") assert.ok(value.length >= schema.minItems, `${at} が足りない`)
  for (const key of schema.required ?? []) assert.ok(Object.hasOwn(value, key), `${at}.${key} がない`)
  if (schema.additionalProperties === false) for (const key of Object.keys(value)) assert.ok(Object.hasOwn(schema.properties, key), `${at}.${key} は使えない`)
  for (const [key, child] of Object.entries(schema.properties ?? {})) if (Object.hasOwn(value ?? {}, key)) validate(child, value[key], `${at}.${key}`)
  if (schema.items && type === "array") value.forEach((v, i) => validate(schema.items, v, `${at}[${i}]`))
}
