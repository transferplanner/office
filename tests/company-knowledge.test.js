import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  COMPANY_BLOCK_CHAR_LIMIT,
  PRODUCT_LIMIT,
  createProduct,
  formatCompanyBlock,
  productIdForText,
  productSummary,
  removeProduct,
  sanitizeProducts,
  upsertProduct,
} from "../src/domain/company-knowledge.js";

function sampleProduct(overrides = {}) {
  return createProduct({
    id: "odin-transfer",
    name: "오딘 편입플래너",
    url: "https://odintransferplanner.web.app",
    audience: "편입 준비생",
    pricing: "평생 / 1개월 / 3개월 이용권",
    pitch: "막연한 불안감을 수치화된 확신으로.",
    ...overrides,
  });
}

test("제품 카드를 만들 때 이름은 반드시 있어야 한다", () => {
  assert.throws(() => createProduct({ name: "  " }), /제품 이름/);
});

test("제품 카드는 빈 칸을 빈 문자열로 채워 둔다", () => {
  const product = createProduct({ id: "p1", name: "글본" });

  assert.equal(product.name, "글본");
  assert.equal(product.url, "");
  assert.equal(product.audience, "");
  assert.deepEqual(product.docs, []);
});

test("같은 제품을 다시 넣으면 덮어쓰고, 새 제품은 뒤에 붙는다", () => {
  const first = sampleProduct();
  const list = upsertProduct([], first);
  assert.equal(list.length, 1);

  const renamed = { ...first, name: "오딘 편입플래너 v2" };
  const replaced = upsertProduct(list, renamed);
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].name, "오딘 편입플래너 v2");

  const added = upsertProduct(replaced, sampleProduct({ id: "geulbon", name: "글본" }));
  assert.equal(added.length, 2);
  assert.equal(added[1].name, "글본");
});

test("제품 수에는 상한이 있다", () => {
  let list = [];
  for (let index = 0; index < PRODUCT_LIMIT + 5; index += 1) {
    list = upsertProduct(list, sampleProduct({ id: `p${index}`, name: `제품 ${index}` }));
  }
  assert.equal(list.length, PRODUCT_LIMIT);
});

test("제품을 지운다", () => {
  const list = upsertProduct([], sampleProduct());
  assert.deepEqual(removeProduct(list, "odin-transfer"), []);
  assert.equal(removeProduct(list, "없는-것").length, 1);
});

test("저장본이 망가져 있으면 쓸 수 있는 것만 되살린다", () => {
  const restored = sanitizeProducts([
    { id: "ok", name: "글본", url: "https://geulbon.com", docs: [{ id: "d1", title: "소개", body: "본문" }] },
    { id: "no-name", url: "https://example.com" },
    "문자열",
    null,
    { id: "docs-broken", name: "공동", docs: "문서가 아님" },
  ]);

  assert.equal(restored.length, 2);
  assert.equal(restored[0].docs.length, 1);
  assert.deepEqual(restored[1].docs, []);
});

test("사장이 안 넣었으면 블록이 비어 있다", () => {
  assert.equal(formatCompanyBlock([]), "");
  assert.equal(formatCompanyBlock(null), "");
});

test("블록에 제품 이름과 주소, 파는 것이 들어간다", () => {
  const block = formatCompanyBlock([sampleProduct()]);

  assert.match(block, /우리 회사 제품/);
  assert.match(block, /오딘 편입플래너/);
  assert.match(block, /odintransferplanner\.web\.app/);
  assert.match(block, /편입 준비생/);
  assert.match(block, /평생 \/ 1개월 \/ 3개월 이용권/);
  assert.match(block, /막연한 불안감을 수치화된 확신으로/);
  // 모르는 것을 지어내지 말라는 지침이 함께 나가야 한다.
  assert.match(block, /지어내지/);
});

test("한 제품을 지정하면 그 제품의 문서 전문까지 붙는다", () => {
  const withDoc = {
    ...sampleProduct(),
    docs: [{ id: "d1", title: "사용 설명서", body: "추합은 7차까지 관리합니다." }],
  };
  const other = sampleProduct({ id: "geulbon", name: "글본" });

  const focused = formatCompanyBlock([withDoc, other], { productId: "odin-transfer" });
  assert.match(focused, /사용 설명서/);
  assert.match(focused, /추합은 7차까지 관리합니다/);
  // 지정하지 않은 제품도 이름 정도는 알고 있어야 한다.
  assert.match(focused, /글본/);

  const plain = formatCompanyBlock([withDoc, other]);
  assert.doesNotMatch(plain, /추합은 7차까지 관리합니다/);
});

test("블록이 아무리 길어도 상한을 넘지 않는다", () => {
  const huge = {
    ...sampleProduct(),
    docs: [{ id: "d1", title: "긴 문서", body: "가".repeat(50000) }],
  };

  const block = formatCompanyBlock([huge], { productId: "odin-transfer" });
  assert.ok(block.length <= COMPANY_BLOCK_CHAR_LIMIT, `블록 길이 ${block.length}`);
});

test("한 줄 요약은 이름과 대상, 주소를 담는다", () => {
  assert.equal(
    productSummary(sampleProduct()),
    "오딘 편입플래너 (편입 준비생) — https://odintransferplanner.web.app",
  );
  assert.equal(productSummary(createProduct({ id: "x", name: "이름만" })), "이름만");
});

test("지시문에 나온 제품 이름으로 담당 제품을 찾는다", () => {
  const products = [
    createProduct({ id: "odin-transfer", name: "오딘 편입플래너", url: "https://odintransferplanner.web.app" }),
    createProduct({ id: "geulbon", name: "글본", url: "https://geulbon.com" }),
  ];

  assert.equal(productIdForText(products, "글본 랜딩 카피 3안 만들기"), "geulbon");
  assert.equal(productIdForText(products, "오딘 편입플래너 결제 진입점 점검"), "odin-transfer");
  // 주소로 적어도 찾는다.
  assert.equal(productIdForText(products, "geulbon.com 콘솔 오류 수정"), "geulbon");
  // 아무 제품도 안 나오면 고르지 않는다.
  assert.equal(productIdForText(products, "주간 회의록 정리"), null);
  assert.equal(productIdForText([], "글본"), null);
  assert.equal(productIdForText(products, null), null);
});

test("여러 제품이 나오면 먼저 나온 쪽을 고른다", () => {
  const products = [
    createProduct({ id: "a", name: "글본" }),
    createProduct({ id: "b", name: "공동" }),
  ];

  assert.equal(productIdForText(products, "공동 지도를 글본 방식으로"), "b");
});

test("이름 뒤 괄호는 떼고 찾는다", () => {
  const products = [createProduct({ id: "gongdong", name: "공동 (空洞)" })];

  assert.equal(productIdForText(products, "공동 지도 타일 로딩 확인"), "gongdong");
  assert.equal(productIdForText(products, "공동 (空洞) 발표 자료"), "gongdong");
});
