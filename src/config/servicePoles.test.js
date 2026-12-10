// DL-HOMEPAGE-LOT-01 — regrouping the homepage services into poles must never drop a service.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SERVICE_POLES, groupServicesByPole } from "./servicePoles.js";

const homepageServices = ["site", "repair", "seo", "social", "connect", "feature", "mvp"].map((icon) => ({
  icon,
  title: `service-${icon}`,
}));

test("the three validated poles, in order, with FR and EN copy", () => {
  assert.deepEqual(SERVICE_POLES.map((pole) => pole.id), ["web", "marketing", "ai"]);
  assert.deepEqual(SERVICE_POLES.map((pole) => pole.title.fr), [
    "Sites web & SEO",
    "Marketing & réseaux sociaux",
    "IA & automatisation",
  ]);
  for (const pole of SERVICE_POLES) {
    for (const field of [pole.title, pole.description]) {
      assert.ok(field.fr.trim() && field.en.trim(), `${pole.id} needs FR and EN copy`);
    }
  }
});

test("each service icon belongs to exactly one pole", () => {
  const icons = SERVICE_POLES.flatMap((pole) => pole.icons);
  assert.equal(new Set(icons).size, icons.length);
});

test("the seven homepage services are all placed, MVP under AI, order kept", () => {
  const { poles, unassigned } = groupServicesByPole(homepageServices);
  assert.deepEqual(unassigned, []);
  assert.deepEqual(
    poles.map((pole) => pole.services.map((service) => service.icon)),
    [["site", "repair", "seo"], ["social"], ["connect", "feature", "mvp"]],
  );
  assert.equal(poles.flatMap((pole) => pole.services).length, homepageServices.length);
});

test("an unknown service is kept as unassigned instead of disappearing", () => {
  const extra = { icon: "unknown", title: "New service" };
  const { poles, unassigned } = groupServicesByPole([...homepageServices, extra]);
  assert.deepEqual(unassigned, [extra]);
  assert.equal(poles.flatMap((pole) => pole.services).length, homepageServices.length);
});

test("a pole with no service is not rendered", () => {
  const { poles } = groupServicesByPole(homepageServices.filter((service) => service.icon !== "social"));
  assert.deepEqual(poles.map((pole) => pole.id), ["web", "ai"]);
});
