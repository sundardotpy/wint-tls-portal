// Opens the database console (Metabase, a blank native query on the Wint database) in a new tab, so the
// query can be pasted straight in.
export const DB_CONSOLE_URL =
  "https://wint-wealth.metabaseapp.com/question#eyJkYXRhc2V0X3F1ZXJ5Ijp7ImRhdGFiYXNlIjo3NCwibGliL3R5cGUiOiJtYnFsL3F1ZXJ5Iiwic3RhZ2VzIjpbeyJsaWIvdHlwZSI6Im1icWwuc3RhZ2UvbmF0aXZlIiwibmF0aXZlIjoiIiwidGVtcGxhdGUtdGFncyI6W119XX0sImRpc3BsYXkiOiJ0YWJsZSIsInBhcmFtZXRlcnMiOltdLCJ0eXBlIjoicXVlc3Rpb24iLCJ2aXN1YWxpemF0aW9uX3NldHRpbmdzIjp7fX0=";

// Headings for the two kinds of query. Anything that changes data is run with the authorised POC; lookups are run by us in Metabase.
export const GROUP_CHANGE = "Queries to run with Shashank";
export const GROUP_LOOKUP = "Queries to check user data in Metabase";
