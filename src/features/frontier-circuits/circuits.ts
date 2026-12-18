import type { TrackConfigEntry } from '../../config/trackLayoutConfig';

type Point=[number,number,number];
const route=(id:TrackConfigEntry['id'],name:string,subtitle:string,theme:TrackConfigEntry['theme'],
  fogHex:number,barrierHex:number,points:Point[],lines:number[]):TrackConfigEntry=>({
    id,name,subtitle,theme,customHaze:true,fogHex,barrierHex,boostHex:0xff9c32,
    crystalHex:barrierHex,showCloudSea:theme!=='warp',checkpointsCount:8,halfWidth:13,
    controlPoints:points.map(([x,y,z])=>({x,y,z})),
    boostPadFractions:lines.map((offset,i)=>({fraction:(i+.55)/lines.length,offset})),
    repairPadFractions:[2,6,9].map((i,k)=>({fraction:i/lines.length,offset:[-4,4,0][k]!})),
  });

export default [
  route('tideway','Tideway','Coastal viaduct','dawn',0x73bad4,0x13f3cc,[
    [0,20,0],[0,20,235],[-110,12,435],[-360,15,540],[-565,42,435],[-565,56,240],
    [-375,29,170],[-235,22,65],[-350,13,-80],[-570,15,-165],[-605,24,-385],
    [-405,40,-465],[-160,32,-365],[0,20,-180],
  ],[0,5,0,-5,-6,0,5,2,-4,3]),
  route('ion-glacier','Ion Glacier','Crystal switchbacks','warp',0x5580b8,0x93f3ff,[
    [0,24,0],[0,24,165],[135,38,310],[170,56,505],[325,70,625],[525,40,500],
    [440,20,310],[290,15,220],[380,30,80],[620,54,0],[670,64,-170],[490,32,-250],
    [245,26,-200],[175,46,-385],[-20,45,-445],[-130,30,-295],[-20,24,-140],
  ],[4,-4,0,5,-6,1,6,-5,0,6,-3,3]),
  route('solar-forge','Solar Forge','Reactor valley','edge',0xdc7944,0xffad40,[
    [0,15,0],[0,15,245],[60,20,505],[-70,55,705],[-285,72,670],[-405,45,430],
    [-650,38,280],[-625,30,115],[-440,15,55],[-315,23,180],[-205,50,90],
    [-245,65,-140],[-420,42,-340],[-315,32,-505],[-70,18,-385],[0,15,-170],
  ],[0,4,6,-3,4,-6,-2,5,1,-5,0,5,0]),
  route('zenith-spire','Zenith Spire','High orbit ascent','orbital',0x6654ae,0xff8afc,[
    [0,32,0],[0,32,165],[120,45,320],[-15,70,490],[65,102,705],[280,92,790],
    [490,62,670],[380,25,450],[300,18,260],[490,35,240],[665,66,380],[810,84,200],
    [685,66,5],[465,44,0],[310,26,-125],[375,41,-345],[175,54,-500],[-15,40,-385],[0,32,-175],
  ],[0,-6,2,5,-4,0,6,-5,3,-6,4,0,6,-4,0]),
];
