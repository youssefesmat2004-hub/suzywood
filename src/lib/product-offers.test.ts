import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getInitialVariantId, getSaleSavings } from "./product-offers";

describe("current sale savings", () => {
  it("shows the tent saving from 3750 to 2000", () => assert.equal(getSaleSavings(3750, 2000), 1750));
  it("shows the bundle saving from 4750 to 4250", () => assert.equal(getSaleSavings(4750, 4250), 500));
  it("follows changed admin prices", () => assert.equal(getSaleSavings(5000, 4100), 900));
  it("does not claim a discount without a lower sale price", () => {
    assert.equal(getSaleSavings(2000, null), 0);
    assert.equal(getSaleSavings(2000, 2100), 0);
  });
});
describe("initial stock selection", () => {
  it("skips the sold-out bundle colour", () => assert.equal(getInitialVariantId([
    { id: "navy", stock_quantity: 0, variant_type: "fabric_color" },
    { id: "cashmere", stock_quantity: 10, variant_type: "fabric_color" },
  ]), "cashmere"));
  it("prefers an available size to a colour", () => assert.equal(getInitialVariantId([
    { id: "navy", stock_quantity: 10, variant_type: "fabric_color" },
    { id: "size", stock_quantity: 10, variant_type: "size" },
  ]), "size"));
  it("keeps unavailable products unavailable", () => assert.equal(getInitialVariantId([{ id: "sold-out", stock_quantity: 0 }]), "sold-out"));
  it("handles products without variants", () => assert.equal(getInitialVariantId([]), ""));
});
