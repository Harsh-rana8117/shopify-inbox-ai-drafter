import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false, // the badge covers the message box on small screens
  // The draft route reads the CSVs at request time, so ship them with it.
  outputFileTracingIncludes: { "/api/draft": ["./*.csv"] },
};

export default config;
