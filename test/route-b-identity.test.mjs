// OLL decision 0035 §2 (Phase 2B-2): the components that do not use `required_when` keep their signatures, guides and
// schemas byte for byte. Every digest of test/route-b-identity.mjs equals the one recorded from main f28c863.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { componentSignature, FIRST_PARTY_COMPONENTS } from "octos-lesson-language";
import { BEFORE_2B2, schemaIdentityDigests, withoutDirectorFacts, withoutSetAddresses } from "./route-b-identity.mjs";
import * as scenarios from "./route-b-scenarios.mjs";

const api = await import(new URL("../lesson-plan.js", import.meta.url));

test("every request of every component before Phase 2B-2, and of every legacy offer, is byte-identical to main, but for the sets' address list", async () => {
  const recorded = JSON.parse(await readFile(new URL("../eval/route-b-schema-identity.json", import.meta.url), "utf8"));
  // Owner 2026-12-09, T5 (a): a set's parameter names only what the lesson can change after the call. With that list
  // written back as a plain string every digest equals main's; a legacy offer has no sets and is byte-identical as built.
  // North Star M4 (owner 2026-12-17): the outline's Director facts, and their prompt lines and forwarded facts, are
  // written back as main had them (`withoutDirectorFacts`); every digest then still equals main's.
  const measured = schemaIdentityDigests(api, scenarios, (schema) => withoutSetAddresses(withoutDirectorFacts(schema)));
  const asBuilt = schemaIdentityDigests(api, scenarios, withoutDirectorFacts).first_requests;
  const legacy = Object.keys(asBuilt).filter((key) => !key.split(" ")[0].includes("@"));
  assert.ok(legacy.length > 0);
  assert.deepEqual(legacy.filter((key) => asBuilt[key] !== recorded.first_requests[key]), []);
  for (const kind of ["first_requests", "visual_parameters", "guides", "schema_properties", "lessons"]) {
    const changed = Object.keys({ ...recorded[kind], ...measured[kind] }).filter((key) => JSON.stringify(recorded[kind][key]) !== JSON.stringify(measured[kind][key]));
    assert.deepEqual(changed.slice(0, 20), [], `${kind}: ${changed.length} changed`);
  }
  // The sizes, so a shrunk table cannot pass: the 41 offers of the six, none, each legacy recipe alone and all of them.
  assert.equal(Object.keys(recorded.first_requests).length, (41 + 1 + api.OFFERED_RECIPES.length + 1) * 6 * 4);
  assert.equal(Object.keys(recorded.lessons).length, 8);
  for (const row of Object.values(recorded.lessons)) assert.equal(row.error, null);
});

test("the six's signatures as OLL states them have no `required_when`", () => {
  for (const component of BEFORE_2B2) {
    const definition = FIRST_PARTY_COMPONENTS.find((each) => `${each.id}@${each.major}` === component);
    assert.equal(definition.signature.some((parameter) => "required_when" in parameter), false, component);
    assert.equal(JSON.stringify(componentSignature(definition)).includes("required_when"), false, component);
  }
});
