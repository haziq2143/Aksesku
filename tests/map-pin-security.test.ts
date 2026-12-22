import { describe, expect, it } from "vitest";
import {
  buildClusterPinHtml,
  buildPinHtml,
  escapeHtml,
  formatClusterAriaLabel,
  formatClusterCount,
} from "@/components/map/pin-html";
import { CATEGORY_ICON_ITEMS } from "@/components/map/category-icons";

describe("pin peta", () => {
  it("meng-escape karakter HTML pada nama tempat", () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> & Co`)).toBe(
      `&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; Co`
    );
  });

  it("tidak menyuntikkan HTML pengguna ke DivIcon Leaflet", () => {
    const html = buildPinHtml(
      {
        name: `"><img src=x onerror=alert(1)><script>alert(2)</script>`,
        score: 85,
        label: "Sangat aksesibel",
        label_key: "very_accessible",
        color: "#116149",
      },
      false
    );

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("&lt;script&gt;alert(2)&lt;/script&gt;");
  });

  it("menampilkan angka skor yang tidak melewati ambang label", () => {
    const html = buildPinHtml(
      {
        name: "Fasilitas Uji",
        score: 79.99,
        label: "Cukup aksesibel",
        label_key: "fairly_accessible",
        color: "#6E6200",
      },
      true
    );

    expect(html).toContain(">79</text>");
    expect(html).not.toContain(">80</text>");
  });

  it("menampilkan tanda tanya bila belum ada skor", () => {
    const html = buildPinHtml(
      {
        name: "Fasilitas Uji",
        score: null,
        label: "Data belum tersedia",
        label_key: "unavailable",
        color: "#455A64",
        categorySlug: "rumah-sakit",
        showLabel: true,
      },
      false
    );

    expect(html).toContain(">?</text>");
    expect(html).toContain('fill="#B91C1C"');
    expect(html).toContain("aksesku-poi-dot");
    expect(html).toContain("aksesku-poi-label");
  });

  it("meng-escape label nama pin saat showLabel aktif", () => {
    const html = buildPinHtml(
      {
        name: `<img src=x onerror=alert(1)> RS`,
        score: null,
        label: "Data belum tersedia",
        label_key: "unavailable",
        color: "#455A64",
        categorySlug: "rumah-sakit",
        showLabel: true,
      },
      false
    );

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("merender ikon SVG berbeda untuk seluruh 8 kategori fasilitas", () => {
    const rendered = CATEGORY_ICON_ITEMS.map((item) =>
      buildPinHtml(
        {
          name: item.label,
          score: 84,
          label: "Sangat aksesibel",
          label_key: "very_accessible",
          color: "#0B7A62",
          categorySlug: item.slug,
        },
        false
      )
    );

    expect(new Set(rendered).size).toBe(8);
  });

  it("menolak categorySlug dan warna berbahaya dengan fallback aman", () => {
    const html = buildPinHtml(
      {
        name: "Fasilitas Uji",
        score: 55,
        label: "Aksesibilitas terbatas",
        label_key: "limited",
        color: `red" onload="alert(1)`,
        categorySlug: `<script>alert(1)</script>`,
      },
      false
    );

    expect(html).not.toContain("<script");
    expect(html).not.toContain("onload=");
    expect(html).toContain("#455A64");
  });

  it("memformat jumlah cluster secara ringkas dan aman", () => {
    expect(formatClusterCount(7)).toBe("7");
    expect(formatClusterCount(950)).toBe("950");
    expect(formatClusterCount(1000)).toBe("1rb");
    expect(formatClusterCount(2450)).toBe("2,5rb");
    expect(formatClusterCount(1_200_000)).toBe("1,2jt");
    expect(formatClusterCount(Number.NaN)).toBe("0");
    expect(formatClusterCount(-5)).toBe("0");

    const html = buildClusterPinHtml(12345);
    expect(html).toContain(">12,3rb</text>");
    expect(html).toContain("12.345 tempat");
    expect(html).toContain('<svg aria-hidden="true"');
    expect(html).not.toContain("<script");
  });

  it("menyertakan teks tampak pada nama aksesibel cluster dan menandai SVG dekoratif", () => {
    const largeLabel = formatClusterAriaLabel(94520);
    expect(largeLabel.startsWith("94,5rb")).toBe(true);
    expect(largeLabel).toContain("94.520 tempat di area ini");

    const smallLabel = formatClusterAriaLabel(150);
    expect(smallLabel).toBe(
      "150 tempat di area ini. Aktifkan untuk memperbesar peta."
    );

    const unratedPinHtml = buildPinHtml(
      {
        name: "Fasilitas Uji",
        score: null,
        label: "Data belum tersedia",
        label_key: "unavailable",
        color: "#455A64",
        categorySlug: "rumah-sakit",
      },
      false
    );
    const ratedPinHtml = buildPinHtml(
      {
        name: "Fasilitas Uji",
        score: 88,
        label: "Sangat aksesibel",
        label_key: "very_accessible",
        color: "#0B7A62",
        categorySlug: "rumah-sakit",
      },
      false
    );
    expect(unratedPinHtml).toContain('<svg aria-hidden="true"');
    expect(ratedPinHtml).toContain('<svg aria-hidden="true"');
  });
});
