// The days the New Year greeting can play, in IST. After the last one nobody gets it, even if they never opened the portal.
export const inNewYear = (today: string) => today >= "2027-01-01" && today <= "2027-01-31";
