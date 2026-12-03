import { memo, useEffect, useState } from "react";
import { Image, View } from "react-native";
import { SvgUri, SvgXml } from "react-native-svg";
import { assetLocalUri, subscribeAssetReady } from "./assets";
import { DayPeriod } from "./model";
import { iconUrl, isValidIconId } from "./icons";

const ink = "#2b302b";

export const artColors: Record<string, string> = {
  milk: "#e0eced",
  tissue: "#e6eddb",
  oil: "#f3ebcf",
  med: "#eee1d2",
  soap: "#f6e7dc",
  box: "#eae4d6",
};

type HouseTheme = {
  dots: string;
  cloud: string;
  sparkle: string;
  groundTop: string;
  groundFront: string;
  groundSide: string;
  wallFront: string;
  wallSide: string;
  wallBaseFront: string;
  wallBaseSide: string;
  roofBack: string;
  roofMain: string;
  roofEdge: string;
  roofTrim: string;
  roofStroke: string;
  roofRidge: string;
  chimneySide: string;
  chimneyFront: string;
  chimneyCapTop: string;
  chimneyCapFront: string;
  chimneyCapSide: string;
  atticGlass: string;
  doorFrame: string;
  doorFill: string;
  doorGlass: string;
  winFront: string;
  winSideFrame: string;
  winSideGlass: string;
  winSillTop: string;
  winSillEdge: string;
  wallCracks: string;
  trunk: string;
  treeMain: string;
  bushLeft: string;
  bushRight: string;
  stone: string;
  skyExtra: string;
  windowGlow: string;
};

const houseThemes: Record<DayPeriod, HouseTheme> = {
  morning: {
    dots: "#c8b15f",
    cloud: "#fffaf0",
    sparkle: "#fff5cc",
    groundTop: "#c5d69c",
    groundFront: "#eadfb0",
    groundSide: "#bcb18e",
    wallFront: "#fff6dc",
    wallSide: "#efdcb6",
    wallBaseFront: "#dac7a4",
    wallBaseSide: "#c2b391",
    roofBack: "#a3c9b1",
    roofMain: "#64a18d",
    roofEdge: "#437d6b",
    roofTrim: "#fff4cc",
    roofStroke: "#32695b",
    roofRidge: "#97bfaa",
    chimneySide: "#e39c7d",
    chimneyFront: "#f6bd98",
    chimneyCapTop: "#eeb48e",
    chimneyCapFront: "#f7c6a0",
    chimneyCapSide: "#ca866c",
    atticGlass: "#bce0e6",
    doorFrame: "#f0c89a",
    doorFill: "#7bb097",
    doorGlass: "#d7ece8",
    winFront: "#bce0e6",
    winSideFrame: "#fff5d4",
    winSideGlass: "#cce9ee",
    winSillTop: "#dfaa82",
    winSillEdge: "#cb9470",
    wallCracks: "#b8a682",
    trunk: "#ab8e6b",
    treeMain: "#9bc99b",
    bushLeft: "#7bb882",
    bushRight: "#97c49a",
    stone: "#fbf2d4",
    skyExtra:
      '<g stroke="#e9a83b" stroke-width="1.5"><path d="M46 15v-5m14 9 4-4m-28 4-4-4m-4 17h-5"/></g>' +
      '<circle cx="46" cy="34" r="13" fill="#ffe484" stroke="' +
      ink +
      '" stroke-width="1.6"/>' +
      '<path d="M180 8c3-3 0-5 3-7m6 9c2-2 1-4 3-6" fill="none" stroke="#fff9e3" stroke-width="1.5"/>',
    windowGlow: "",
  },
  noon: {
    dots: "#b9a349",
    cloud: "#fff8d0",
    sparkle: "#fff2b3",
    groundTop: "#b8c692",
    groundFront: "#e4d9a3",
    groundSide: "#b4a47f",
    wallFront: "#fff4ce",
    wallSide: "#e7d8a6",
    wallBaseFront: "#d3bf99",
    wallBaseSide: "#baa884",
    roofBack: "#9abb9f",
    roofMain: "#559884",
    roofEdge: "#347763",
    roofTrim: "#fff0bd",
    roofStroke: "#285e53",
    roofRidge: "#8db59d",
    chimneySide: "#dc8e70",
    chimneyFront: "#f5b58c",
    chimneyCapTop: "#e8aa84",
    chimneyCapFront: "#f3bc92",
    chimneyCapSide: "#bf7a60",
    atticGlass: "#87ae9d",
    doorFrame: "#edc291",
    doorFill: "#73a58b",
    doorGlass: "#d3ded0",
    winFront: "#8eb7ab",
    winSideFrame: "#fff2c7",
    winSideGlass: "#a8c8ba",
    winSillTop: "#c58f68",
    winSillEdge: "#dcab7e",
    wallCracks: "#ac9872",
    trunk: "#a38560",
    treeMain: "#8bb794",
    bushLeft: "#649c77",
    bushRight: "#87b18a",
    stone: "#f9edc6",
    skyExtra:
      '<g stroke="' +
      ink +
      '" stroke-width="1.35"><path d="M220 11V7m0 32v4m15-16h4m-30 0h-4m26-11 3-3m-22 22-3 3m22 0 3 3m-22-22-3-3"/></g>' +
      '<circle cx="220" cy="27" r="10.5" fill="#fff1a8" stroke="' +
      ink +
      '" stroke-width="1.6"/>',
    windowGlow: "",
  },
  evening: {
    dots: "#7d8fa8",
    cloud: "#b6c3d8",
    sparkle: "#fff3b8",
    groundTop: "#839880",
    groundFront: "#a7a495",
    groundSide: "#7d7b74",
    wallFront: "#e0d8c8",
    wallSide: "#c2bcb4",
    wallBaseFront: "#a8a299",
    wallBaseSide: "#8e8a84",
    roofBack: "#668496",
    roofMain: "#416278",
    roofEdge: "#2c4659",
    roofTrim: "#cfd4d8",
    roofStroke: "#263c4d",
    roofRidge: "#58768a",
    chimneySide: "#9c675b",
    chimneyFront: "#b87c6e",
    chimneyCapTop: "#aa7265",
    chimneyCapFront: "#c28779",
    chimneyCapSide: "#825247",
    atticGlass: "#ffd966",
    doorFrame: "#c29c76",
    doorFill: "#527a72",
    doorGlass: "#ffea9e",
    winFront: "#ffd966",
    winSideFrame: "#d8d1c2",
    winSideGlass: "#ffd966",
    winSillTop: "#9a7054",
    winSillEdge: "#b08467",
    wallCracks: "#938e87",
    trunk: "#78624b",
    treeMain: "#577f6b",
    bushLeft: "#426959",
    bushRight: "#567d69",
    stone: "#b6b1a3",
    skyExtra:
      '<path d="M46 14a13 13 0 1 0 14 16 10.5 10.5 0 1 1-14-16z" fill="#ffe98c" stroke="' +
      ink +
      '" stroke-width="1.6"/>' +
      '<path d="m72 22 1.5-4 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5zM215 16l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#fff3b8" stroke="' +
      ink +
      '" stroke-width="1.2"/>' +
      '<circle cx="144" cy="14" r="1.6" fill="#fff3b8" stroke="none"/>' +
      '<circle cx="242" cy="36" r="1.4" fill="#fff3b8" stroke="none"/>' +
      '<path d="M180 7c3-2 1-5 4-7m5 9c2-2 1-4 3-6" fill="none" stroke="#dce5f2" stroke-width="1.4"/>',
    windowGlow:
      '<g stroke="none" opacity="0.42" fill="#ffe88a">' +
      '<path d="m61 93 20 6v25l-20-6z"/>' +
      '<path d="m159 110 40-13v27l-40 13z"/>' +
      '<circle cx="96" cy="69" r="10"/>' +
      "</g>",
  },
};

const roofLines = Array.from({ length: 10 }, (_, i) => {
  const d = i * 7;
  return (
    '<path d="M' + (96 + d) + " " + (44 - d * 0.32) + 'q2 9 11 17l37 47" />'
  );
}).join("");
const houseDots = Array.from(
  { length: 60 },
  (_, i) =>
    '<circle cx="' +
    (32 + ((i * 67) % 213)) +
    '" cy="' +
    (129 + ((i * 37) % 48)) +
    '" r=".9"/>',
).join("");
const houseXmlCache: Partial<Record<DayPeriod, string>> = {};
function getHouseXml(period: DayPeriod): string {
  const cached = houseXmlCache[period];
  if (cached) return cached;
  const t = houseThemes[period];
  const xml =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 262 190"><g fill="' +
    t.dots +
    '" opacity=".72">' +
    houseDots +
    '</g><g stroke="' +
    ink +
    '" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">' +
    t.skyExtra +
    '<g fill="' +
    t.cloud +
    '"><path d="M183 25c-1-5 4-8 9-7 1-10 15-11 19-3 6-4 13 0 14 5 7 0 8 4 8 5z"/><path d="M27 53c0-5 4-7 8-6 2-8 12-8 15-2 5-1 10 1 10 6z"/></g><path d="m26 81 2-5 2 5 5 2-5 2-2 5-2-5-4-2zM230 55l2-4 1 4 4 2-4 1-1 4-2-4-3-1z" fill="' +
    t.sparkle +
    '"/><path d="m28 149 95 28 109-35-94-30z" fill="' +
    t.groundTop +
    '"/><path d="m28 149 95 28v4l-95-28z" fill="' +
    t.groundFront +
    '"/><path d="m123 177 109-35v4l-109 35z" fill="' +
    t.groundSide +
    '"/><path d="m56 89 41-49 48 66-1 61-88-26z" fill="' +
    t.wallFront +
    '"/><path d="m145 106 70-25v64l-71 22z" fill="' +
    t.wallSide +
    '"/><path d="m55 134 90 27v6l-90-27z" fill="' +
    t.wallBaseFront +
    '"/><path d="m145 161 70-23v7l-71 22z" fill="' +
    t.wallBaseSide +
    '"/><path d="m48 88 47-55 72-23-45 55z" fill="' +
    t.roofBack +
    '"/><path d="m95 33 53 67 76-24-56-67z" fill="' +
    t.roofMain +
    '"/><path d="m95 33 0 7 51 68 78-25v-7l-76 24z" fill="' +
    t.roofEdge +
    '"/><path d="m47 88 48-55 53 67-3 8-50-63-42 49z" fill="' +
    t.roofTrim +
    '"/><g stroke="' +
    t.roofStroke +
    '" stroke-width="1.1">' +
    roofLines +
    '</g><path d="m93 31 75-24 3 4-75 24z" fill="' +
    t.roofRidge +
    '"/><path d="m171 40 0-27 13-4 1 25-6 8z" fill="' +
    t.chimneySide +
    '"/><path d="m171 13 8 3v26l-8-2z" fill="' +
    t.chimneyFront +
    '"/><path d="m168 10 15-5 5 3-10 6z" fill="' +
    t.chimneyCapTop +
    '"/><path d="m168 10 10 4v5l-10-4z" fill="' +
    t.chimneyCapFront +
    '"/><path d="m178 14 10-6v6l-10 5z" fill="' +
    t.chimneyCapSide +
    '"/><path d="m174 24 4 1m1 5 5-2" fill="none"/>' +
    t.windowGlow +
    '<ellipse cx="96" cy="69" rx="7" ry="8" fill="' +
    t.atticGlass +
    '" transform="rotate(-15 96 69)"/><path d="m94 63 2 12m-6-8 12 4" stroke-width="1.5"/><path d="m85 149 0-29q1-20 16-15 13 3 13 22v31z" fill="' +
    t.doorFrame +
    '"/><path d="m90 151 0-30q1-14 11-11 9 3 9 15v32z" fill="' +
    t.doorFill +
    '"/><path d="m94 119 10 3v12l-10-3z" fill="' +
    t.doorGlass +
    '"/><circle cx="105" cy="142" r="1.5" fill="#302c26"/><path d="m80 149 33 10-7 4-34-10z" fill="' +
    t.groundFront +
    '"/><path d="m72 153 34 10v3l-34-10z" fill="' +
    t.wallBaseSide +
    '"/><path d="m64 96 14 4v21l-14-4z" fill="' +
    t.winFront +
    '"/><path d="m70 98 0 21m-7-14 15 5"/><path d="m62 117 18 5v4l-18-5z" fill="' +
    t.winSillTop +
    '"/><path d="m158 111 42-14v27l-42 14z" fill="' +
    t.winSideFrame +
    '"/><path d="m162 113 34-11v20l-34 11z" fill="' +
    t.winSideGlass +
    '"/><path d="m179 107 0 21m-16-7 33-11"/><path d="m156 138 45-15 4 2-45 15z" fill="' +
    t.winSillTop +
    '"/><path d="m160 140 45-15v4l-45 15z" fill="' +
    t.winSillEdge +
    '"/><g fill="none" stroke="' +
    t.wallCracks +
    '" stroke-width="1"><path d="m60 128 7 2m63 18 8 2m-18-6 5 1m73-10 7-2m-19 10 6-2m2-40 7-2"/></g><path d="m40 143 0-30 4-2 1 31z" fill="' +
    t.trunk +
    '"/><path d="M39 128c-14 1-18-9-12-16-9-8-6-19 1-22-4-10 1-17 8-16 2-10 17-8 18 2 10 1 12 12 7 19 7 6 6 17-2 20 3 9-7 16-16 12z" fill="' +
    t.treeMain +
    '"/><path d="m41 140-1-50m0 25-7-9m8-2 10-12m-10 29 9-6" fill="none"/><path d="M120 157c-5-2-5-9-1-11-1-6 7-9 10-4 5-3 10 1 9 6 5 4 2 9-1 10z" fill="' +
    t.bushLeft +
    '"/><path d="M209 149c-8 1-11-5-8-9-2-6 5-10 9-7 1-7 10-10 14-4 5-2 9 3 7 7 6 5 2 10-3 11z" fill="' +
    t.bushRight +
    '"/><path d="m216 148 0-9m-1 5-5-4m6 2 6-7" fill="none" stroke-width="1.3"/><g fill="' +
    t.stone +
    '"><path d="m66 155 25 7-9 4-23-7z"/><path d="m51 160 25 8-9 4-25-8z"/></g><path d="m20 145-2-4m2 4 3-5m214-6 2-4m-1 5 3-1m-88 39 3-4m-2 5 4-2" fill="none" stroke-width="1.4"/></g></svg>';
  houseXmlCache[period] = xml;
  return xml;
}

export const HouseArt = memo(function HouseArt({
  width = 228,
  height = 174,
  period = "noon",
}: {
  width?: number;
  height?: number;
  period?: DayPeriod;
}) {
  return <SvgXml width={width} height={height} xml={getHouseXml(period)} />;
});

const objects: Record<string, string> = {
  milk: '<path fill="#b6d4df" d="m24 16 23-2 6 7-2 37-25 3-6-6 1-31z"/><path fill="#faf8dc" d="m24 16 23-2-2 8-24 3z"/><path fill="#89b9ce" d="m45 22 8-1-2 37-7 3z"/><path fill="#fdfbe8" d="m21 29 24-3-1 21-24 3z"/><path fill="#4d8da9" d="m23 12 24-2 .5 5-24 2z"/><path fill="#4b8dab" stroke="none" d="m23 32 4-.5 2 4 2-5 4-.5-1 11-3 .5.6-6-2 4-2-3-.5 6-4 .5z"/><path d="m36 33 5-.6m-5 4 5-.6m-16 7 15-2" stroke-width="1.2"/>',
  tissue:
    '<path fill="#fffaf0" d="M23 31c1-8-1-14-5-19 8-2 12 5 17 2 7-4 13-5 16-3-5 5-8 12-8 19z"/><path d="m25 13 7 13m9-12-6 12" stroke="#b9b9a7" fill="none"/><path fill="#bbd7c5" d="m8 31 39-6 14 9-39 9z"/><path fill="#80ae98" d="m8 31 14 12 1 15L9 47z"/><path fill="#a4c9b0" d="m22 43 39-9-1 17-37 7z"/><path fill="#f7efd9" d="m29 44 23-5v9l-23 5z"/><path d="m34 46 12-3" stroke-width="1.2"/>',
  oil: '<path fill="#789965" d="m27 16 13-2 1 10q8 3 9 12l3 22q0 3-9 5l-17 2q-4 0-4-7l-2-23q0-5 7-10z"/><path fill="#e7c069" d="m26 9 14-2 1 9-14 2z"/><path d="m29 10 1 6m3-7 1 6m3-7 1 6" stroke-width="1"/><path fill="#eee7c7" d="m23 36 26-4 2 17-27 5z"/><path fill="none" d="m31 48 12-12m-8 8q-7-11-7-3 1 5 7 3m1-2q10 3 7-2-2-2-7 2" stroke="#536f49" stroke-width="1.2"/>',
  soap: '<path fill="#d0b6a6" d="m25 12 13-1 1 11-13 1z"/><path fill="#e3ded0" d="m23 10 22-1 5 4-13 1-13 1z"/><path fill="#efbd94" d="M19 30q0-6 8-7l12-1q7-1 8 7l2 25q0 5-5 6l-20 1q-5 0-5-5z"/><path fill="#fff3d8" d="m20 34 27-2 1 16-27 3z"/><path d="m28 41 13-1"/>',
  med: '<path fill="#c19979" d="M21 25q0-4 6-6V15l17-1v5q7 2 7 8v27q0 6-6 6l-19 1q-5 0-5-5z"/><path fill="#e0c88c" d="m24 10 22-1v8l-22 1z"/><path fill="#fff2d5" d="m21 31 30-1v19l-30 1z"/><path d="M36 35v11m-6-5 12-1" stroke="#b55643" stroke-width="3"/>',
  box: '<path fill="#e8c995" d="m8 25 28-13 25 14-28 14z"/><path fill="#d7b17d" d="m8 25 25 15v22L8 47z"/><path fill="#edcf9f" d="m33 40 28-14v23L33 62z"/><path fill="#f4e7c3" d="m19 20 7-3 25 14-7 4z"/><path fill="#f4e7c3" d="m44 35 7-4v12l-7 3z"/><path d="m13 42 10 5m-10-1 5 3" stroke-width="1.5"/>',
};

const itemArtXmlCache: Record<string, string> = {};
function getItemArtXml(kind: string): string {
  const key = objects[kind] ? kind : "box";
  if (!itemArtXmlCache[key]) {
    itemArtXmlCache[key] =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><g stroke="' +
      ink +
      '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" transform="rotate(-6 35 37)">' +
      objects[key] +
      "</g></svg>";
  }
  return itemArtXmlCache[key];
}

export const ItemArt = memo(function ItemArt({
  kind = "box",
  size = 57,
}: {
  kind?: string;
  size?: number;
}) {
  return <SvgXml width={size} height={size} xml={getItemArtXml(kind)} />;
});

export const OnlineIcon = memo(function OnlineIcon({
  id,
  size = 32,
  onError,
}: {
  id: string;
  size?: number;
  onError?: () => void;
}) {
  return <SvgUri uri={iconUrl(id)} width={size} height={size} onError={onError} />;
});

export const ItemVisual = memo(
  function ItemVisual({
    item,
    size = 48,
    radius = 10,
  }: {
    item: {
      kind?: string;
      icon?: string;
      imageAssetId?: string;
      imageUrl?: string;
    };
    size?: number;
    radius?: number;
  }) {
    const [imgErr, setImgErr] = useState(false);
    const [iconErr, setIconErr] = useState(false);
    const [assetTick, setAssetTick] = useState(0);

    const imageUri = item.imageAssetId
      ? assetLocalUri(item.imageAssetId)
      : item.imageUrl || "";

    useEffect(() => {
      setImgErr(false);
    }, [imageUri]);

    useEffect(() => {
      if (!item.imageAssetId) return;
      return subscribeAssetReady((readyId) => {
        if (readyId === item.imageAssetId) {
          setImgErr(false);
          setAssetTick((n) => n + 1);
        }
      });
    }, [item.imageAssetId]);

    useEffect(() => {
      setIconErr(false);
    }, [item.icon]);

    const bg = artColors[item.kind || "box"] || artColors.box;

    if (imageUri && !imgErr) {
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            overflow: "hidden",
            backgroundColor: bg,
          }}
        >
          <Image
            key={imageUri + ":" + assetTick}
            source={{ uri: imageUri }}
            resizeMode="cover"
            onError={() => setImgErr(true)}
            style={{ width: size, height: size }}
          />
        </View>
      );
    }

    if (isValidIconId(item.icon) && !iconErr) {
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: bg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <OnlineIcon
            id={item.icon}
            size={Math.round(size * 0.68)}
            onError={() => setIconErr(true)}
          />
        </View>
      );
    }

    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ItemArt kind={item.kind} size={Math.round(size * 0.96)} />
      </View>
    );
  },
  (prev, next) =>
    prev.size === next.size &&
    prev.radius === next.radius &&
    prev.item.kind === next.item.kind &&
    prev.item.icon === next.item.icon &&
    prev.item.imageAssetId === next.item.imageAssetId &&
    prev.item.imageUrl === next.item.imageUrl,
);

const brandMarkXml =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect x="2" y="3" width="39" height="39" rx="11" fill="#2b302b"/><rect x="1" y="1" width="39" height="39" rx="11" fill="#ffda55" stroke="#2b302b" stroke-width="1.8"/><path d="m8 20 12.5-10L33 20l-3 0v11H11V20z" fill="#31332a" stroke="#31332a" stroke-width="2" stroke-linejoin="round"/><path d="M18 24h6v8h-6z" fill="#ffda55"/><path d="M26 11h3v7" stroke="#31332a" stroke-width="2"/></svg>';

export const BrandMark = memo(function BrandMark() {
  return <SvgXml width={39} height={39} xml={brandMarkXml} />;
});

const actions: Record<string, string> = {
  scan: '<g transform="rotate(-5 22 21)"><path d="M5 14V6h9m17 0h8v8m0 14v8h-9M5 28v8h9" fill="none" stroke-width="2.8"/><path d="M10 13v16m4-16v16m5-16v16m3-16v16m6-16v16m5-16v16" fill="none" stroke-width="2.4"/><path d="M2 22h39" stroke="#507fa9" stroke-width="2.5"/></g>',
  ai: '<g transform="rotate(-7 22 22)"><path d="m5 14 7-1 2-5h11l3 5h6q4 0 4 4v15q0 4-4 4H7q-4 0-4-4V18q0-4 2-4z" fill="#e8f5df"/><circle cx="20" cy="24" r="7" fill="#96b69a"/><circle cx="20" cy="24" r="3" fill="#ddedce"/><path d="M8 18h4"/><path d="m34 2 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff2b1"/></g>',
  edit: '<g transform="rotate(5 21 22)"><rect x="6" y="8" width="24" height="30" rx="3" fill="#fff6d8"/><path d="M11 7v5m7-5v5m7-5v5m-14 7h12m-12 6h7m-7 5h6" stroke-width="1.8"/><path d="m20 25 13-18 5 4-14 18-7 4z" fill="#e1ac6b"/><path d="m33 7 2-3q2-2 4 0l1 2q1 1-2 5z" fill="#f5b083"/><path d="m17 33 3-8 4 4z" fill="#fff2c5"/></g>',
};

const actionArtXmlCache: Record<string, string> = {};
function getActionArtXml(kind: string): string {
  if (!actionArtXmlCache[kind]) {
    actionArtXmlCache[kind] =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 42"><g stroke="' +
      ink +
      '" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
      (actions[kind] || "") +
      "</g></svg>";
  }
  return actionArtXmlCache[kind];
}

export const ActionArt = memo(function ActionArt({
  kind,
  size = 38,
}: {
  kind: string;
  size?: number;
}) {
  return <SvgXml width={size} height={size} xml={getActionArtXml(kind)} />;
});
