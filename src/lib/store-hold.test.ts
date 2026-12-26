import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  areAllItemsOrderable,
  isOrderingAllowed,
  isPriceHidden,
} from "./store-hold";

describe("reopened storefront", () => {
  it("allows products across the reopened collection", () => {
    for (const slug of ["teepetent", "tent-swing-bundle", "theswing", "therocker", "aurora-crib", "thenest", "themini", "learningtower"]) {
      assert.equal(isOrderingAllowed(slug), true);
    }
  });

  it("does not allow the measurement gate to be ordered as a regular product", () => {
    assert.equal(isOrderingAllowed("safetygate"), false);
  });

  it("allows mixed carts with previously paused products", () => {
    assert.equal(areAllItemsOrderable([{ slug: "teepetent" }, { slug: "aurora-crib" }]), true);
    assert.equal(areAllItemsOrderable([{ slug: "teepetent" }, { slug: "therocker" }]), true);
  });

  it("rejects empty carts and missing products", () => {
    assert.equal(areAllItemsOrderable([]), false);
    assert.equal(areAllItemsOrderable([{}]), false);
    assert.equal(areAllItemsOrderable([{ slug: "safetygate" }]), false);
  });

  it("shows prices for all products", () => {
    for (const slug of ["thenest", "aurora-crib", "teepetent", "safetygate"]) {
      assert.equal(isPriceHidden(slug), false);
    }
  });
});
