import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false, // the badge covers the message box on small screens
  // The page and routes read the CSVs at request time, so ship them too.
  outputFileTracingIncludes: { "/": ["./Shopify*.csv"], "/api/*": ["./Shopify*.csv"] },
};

export default config;
