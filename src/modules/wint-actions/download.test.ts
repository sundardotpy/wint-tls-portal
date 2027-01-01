// Checks only S3 https links are turned into downloads, and every link in the KYC documents answer is found.
import { describe, expect, it } from "vitest";
import { allowedDownloadUrl, downloadHref, downloadLinksFromJson, fileNameFromUrl, linkLabel } from "./download";

describe("download links", () => {
  const pan = "https://wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com/abc/pan-proof/PAN_DIGILOCKER-OBP.pdf?X-Amz-Signature=1";
  const aadhaar = "https://wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com/abc/aadhaar/AADHAAR.pdf?X-Amz-Signature=2";

  it("accepts only https links on Amazon's storage", () => {
    expect(allowedDownloadUrl(pan)?.hostname).toBe("wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com");
    expect(allowedDownloadUrl(pan.replace("https:", "http:"))).toBeNull();
    expect(allowedDownloadUrl("https://evil.example/file.pdf")).toBeNull();
    expect(allowedDownloadUrl(null)).toBeNull();
  });
  it("finds links in a KYC documents answer, ignoring nulls and duplicates", () => {
    const links = downloadLinksFromJson({ preSignedUrlForPan: pan, preSignedUrlForBank: null, preSignedUrlForAadhaar: aadhaar, again: pan });
    expect(links.map((l) => [l.key, l.fileName])).toEqual([["preSignedUrlForPan", "PAN_DIGILOCKER-OBP.pdf"], ["preSignedUrlForAadhaar", "AADHAAR.pdf"]]);
    expect(links[0].url).toBe(pan);
  });
  it("builds a same-origin download link with the file name encoded", () => {
    expect(fileNameFromUrl(new URL(pan))).toBe("PAN_DIGILOCKER-OBP.pdf");
    expect(decodeURIComponent(downloadHref(pan).split("url=")[1])).toBe(pan);
    expect(linkLabel("preSignedUrlForPan")).toBe("PAN document");
    expect(linkLabel("preSignedUrlForAadhaar")).toBe("Aadhaar document");
  });
});
