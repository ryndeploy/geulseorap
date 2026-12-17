import type { NextConfig } from "next";

// GitHub Pages 주소가 https://ryndeploy.github.io/geulseorap 이라서
// 파일을 미리 만들어 두는 방식(output: "export")과 하위 주소(basePath)를 써요.
// cacheComponents는 이 방식과 같이 못 써서 껐어요.
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/geulseorap",
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
