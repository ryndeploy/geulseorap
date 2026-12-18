// 쓰기 화면의 웹 글꼴. 빌드할 때 받아서 사이트에 같이 올려요(방문자 브라우저가 구글에 따로 묻지 않아요).
// 쓰는 글자 조각만 그때그때 받아서 처음 화면은 무거워지지 않아요.
import { Gowun_Batang, Gowun_Dodum, Nanum_Gothic, Nanum_Myeongjo, Nanum_Pen_Script, Noto_Serif_KR } from "next/font/google";

const nanumMyeongjo = Nanum_Myeongjo({ weight: ["400", "700"], preload: false, display: "swap", variable: "--f-nanum-myeongjo" });
const nanumGothic = Nanum_Gothic({ weight: ["400", "700"], preload: false, display: "swap", variable: "--f-nanum-gothic" });
const notoSerif = Noto_Serif_KR({ weight: ["400", "700"], preload: false, display: "swap", variable: "--f-noto-serif" });
const gowunBatang = Gowun_Batang({ weight: ["400", "700"], preload: false, display: "swap", variable: "--f-gowun-batang" });
const gowunDodum = Gowun_Dodum({ weight: "400", preload: false, display: "swap", variable: "--f-gowun-dodum" });
const nanumPen = Nanum_Pen_Script({ weight: "400", preload: false, display: "swap", variable: "--f-nanum-pen" });

export const webFontVars = [nanumMyeongjo, nanumGothic, notoSerif, gowunBatang, gowunDodum, nanumPen].map((f) => f.variable).join(" ");
