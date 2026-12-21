// Glossary words first used by the lessons of this unit. Same format as lib/glossary.ts.
import type { GlossaryEntry } from "../lib/glossary";

export default {
  // ----- places -----
  台北車站: ["Tái běi chē zhàn", "Taipei Main Station"],
  淡水: ["Dàn shuǐ", "Tamsui"],
  士林夜市: ["Shì lín yè shì", "Shilin Night Market"],
  劍潭: ["Jiàn tán", "Jiantan (MRT stop)"],
  花蓮: ["Huā lián", "Hualien"],

  // ----- 10 MRT -----
  車: ["chē", "vehicle; car"],
  下車: ["xià chē", "to get off (a bus, train)"],
  上車: ["shàng chē", "to get on (a bus, train)"],
  轉車: ["zhuǎn chē", "to change (trains, buses)"],
  往: ["wǎng", "toward"],
  加值: "to top up (a card)",

  // ----- 11 bus -----
  公車站: ["gōng chē zhàn", "bus stop"],
  班: ["bān", "(measure word for a bus or train run)"],
  下一站: ["xià yí zhàn", "next stop"],
  司機: "driver",
  等: "to wait (for)",

  // ----- 12 taxi -----
  小黃: ["xiǎo huáng", "taxi (slang: little yellow)"],
  地址: "address",
  前面: "ahead; in front",
  停: "to stop",
  就: ["jiù", "just; then"],

  // ----- 13 directions -----
  直走: ["zhí zǒu", "to go straight on"],
  路口: "intersection",
  左轉: ["zuǒ zhuǎn", "to turn left"],
  右轉: ["yòu zhuǎn", "to turn right"],
  紅綠燈: "traffic lights",
  對面: "across from; opposite",
  旁邊: "next to; beside",
  走路: "to walk; on foot",
  分鐘: "minute",
  第二: ["dì èr", "second"],
  過: ["guò", "to go past; to cross"],

  // ----- 14 trains -----
  台鐵: ["Tái tiě", "Taiwan Railway (regular trains)"],
  高鐵: "high-speed rail",
  單程: ["dān chéng", "one-way"],
  來回: "there and back; return",
  對號座: ["duì hào zuò", "reserved seat"],
  自由座: ["zì yóu zuò", "non-reserved seat"],

  // ----- 15 bikes and scooters -----
  借車: ["jiè chē", "to rent a bike"],
  還車: ["huán chē", "to return a bike"],
  安全帽: ["ān quán mào", "helmet"],
  戴: ["dài", "to wear (a helmet, hat, glasses)"],
} satisfies Record<string, GlossaryEntry>;
