// Checks only the KYC bucket can be fetched from, and every link in the KYC documents answer is found or counted.
import { describe, expect, it } from "vitest";
import { documentLinks, documentUrl, fileNameFromUrl, linkLabel } from "./download";

describe("document links", () => {
  const pan = "https://wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com/abc/pan-proof/PAN_DIGILOCKER-OBP.pdf?X-Amz-Signature=1";
  const aadhaar = "https://wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com/abc/aadhaar/AADHAAR.pdf?X-Amz-Signature=2";

  it("accepts only https links to the KYC bucket, not other Amazon hosts", () => {
    expect(documentUrl(pan)?.href).toBe(pan);
    for (const bad of [
      pan.replace("https:", "http:"), pan.replace(".com/", ".com:8443/"), pan.replace(".com/", ".com.evil.example/"),
      "https://checkip.amazonaws.com/", "https://ec2-1-2-3-4.ap-south-1.compute.amazonaws.com/", "https://other-bucket.s3.ap-south-1.amazonaws.com/a.pdf",
      "https://evil.example/file.pdf", "not a link", null,
    ]) expect(documentUrl(bad)).toBeNull();
  });
  it("finds links in a KYC documents answer, ignoring nulls and duplicates", () => {
    const { links, unknown } = documentLinks({ preSignedUrlForPan: pan, preSignedUrlForBank: null, preSignedUrlForAadhaar: aadhaar, again: pan });
    expect(links.map((l) => [l.key, l.fileName])).toEqual([["preSignedUrlForPan", "PAN_DIGILOCKER-OBP.pdf"], ["preSignedUrlForAadhaar", "AADHAAR.pdf"]]);
    expect([links[0].url, unknown]).toEqual([pan, 0]);
  });
  it("counts links it will not follow, so they are not mistaken for no documents", () => {
    expect(documentLinks({ preSignedUrlForBank: "https://other-bucket.s3.ap-south-1.amazonaws.com/a.pdf" })).toEqual({ links: [], unknown: 1 });
    expect(documentLinks({ preSignedUrlForPan: null })).toEqual({ links: [], unknown: 0 });
  });
  it("names the file and the document", () => {
    expect(fileNameFromUrl(new URL(pan))).toBe("PAN_DIGILOCKER-OBP.pdf");
    expect(linkLabel("preSignedUrlForPan")).toBe("PAN document");
    expect(linkLabel("preSignedUrlForAadhaar")).toBe("Aadhaar document");
  });
});
