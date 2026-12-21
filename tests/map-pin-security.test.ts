import { describe, expect, it } from "vitest";
import { buildPinHtml, escapeHtml } from "@/components/map/pin-html";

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
      },
      false
    );

    expect(html).toContain(">?</text>");
  });
});
