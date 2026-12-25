import {BaseClient,BaseResponse,fromCustomClient,Pool,type GeoTIFF,type GeoTIFFImage} from 'geotiff';
import proj4 from 'proj4';
import manifest from './ebro-sheets.json' with {type:'json'};

const SIZE=256;
const WORLD=2*Math.PI*6378137;
const GRID=8;
const CELL=SIZE/GRID;
const toNative=proj4('EPSG:3857','+proj=utm +zone=30 +ellps=GRS80 +units=m +no_defs');
const pool=typeof Worker==='undefined'?undefined:new Pool(2);
type Sheet=(typeof manifest.sheets)[number];
type Bounds=readonly number[];

class CnigRangeResponse extends BaseResponse{
  constructor(private readonly response:Response,private readonly start:number,private readonly end:number,
    private readonly total:number){super();}
  get ok(){return this.response.ok;}
  get status(){return this.response.status;}
  getHeader(name:string){
    // The CNIG returns 206 and the requested bytes. The browser hides Content-Range cross-origin.
    return this.response.headers.get(name)??(name.toLowerCase()==='content-range'
      ?`bytes ${this.start}-${this.end}/${this.total}`:undefined);
  }
  async getData(){
    const data=await this.response.arrayBuffer();
    if(data.byteLength!==this.end-this.start+1)throw new Error('El CNIG devolvió un fragmento de tamaño inesperado.');
    return data;
  }
}

class CnigRangeClient extends BaseClient{
  constructor(private readonly sheet:Sheet){super(sheet.url);}
  async request(options?:RequestInit){
    const range=new Headers(options?.headers).get('Range')?.match(/^bytes=(\d+)-(\d+)$/);
    if(!range)throw new Error('Se requiere un intervalo de bytes para leer la hoja del CNIG.');
    const start=Number(range[1]),end=Math.min(Number(range[2]),this.sheet.bytes-1);
    const response=await fetch(this.url,{headers:{Range:`bytes=${start}-${end}`},signal:options?.signal});
    if(response.status!==206){
      await response.body?.cancel();
      throw new Error(`El CNIG no sirvió el fragmento de la hoja ${this.sheet.code} (${response.status}).`);
    }
    return new CnigRangeResponse(response,start,end,this.sheet.bytes);
  }
}

type Raster={first:GeoTIFFImage;overviews:GeoTIFFImage[]};
const cache=new Map<string,Promise<Raster>>();

async function openSheet(sheet:Sheet):Promise<Raster>{
  const options={allowFullFile:false,blockSize:65536,cacheSize:32};
  const tiff:GeoTIFF=await fromCustomClient(new CnigRangeClient(sheet),options);
  const first=await tiff.getImage();
  const images=await Promise.all(Array.from({length:await tiff.getImageCount()},(_,index)=>tiff.getImage(index)));
  if(first.getGeoKeys()?.ProjectedCSTypeGeoKey!==25830||first.getSamplesPerPixel()!==2||
    first.getWidth()!==sheet.width||first.getHeight()!==sheet.height){
    throw new Error(`La hoja ${sheet.code} ya no coincide con la edición verificada del CNIG.`);
  }
  return {first,overviews:images.filter(image=>image.getSamplesPerPixel()===2).sort((a,b)=>a.getWidth()-b.getWidth())};
}

function raster(sheet:Sheet){
  const cached=cache.get(sheet.code);
  cache.delete(sheet.code);
  const pending=cached??openSheet(sheet).catch(error=>{
    if(cache.get(sheet.code)===pending)cache.delete(sheet.code);
    throw error;
  });
  cache.set(sheet.code,pending);
  if(cache.size>16)cache.delete(cache.keys().next().value!);
  return pending;
}

function intersects(a:Bounds,b:Bounds){return a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];}

function tileBounds(z:number,x:number,y:number){
  const side=WORLD/2**z,west=x*side-WORLD/2,north=WORLD/2-y*side;
  return [west,north-side,west+side,north];
}

function nativePixels(box:Bounds){
  const dx=(box[2]-box[0])/GRID,dy=(box[3]-box[1])/GRID;
  const grid=Array.from({length:GRID+1},(_,row)=>Array.from({length:GRID+1},(_,col)=>
    toNative.forward([box[0]+dx*col,box[3]-dy*row])));
  const pixels=new Float64Array(SIZE*SIZE*2);
  for(let y=0;y<SIZE;y++){
    const row=Math.floor(y/CELL),v=(y+.5-row*CELL)/CELL;
    for(let x=0;x<SIZE;x++){
      const col=Math.floor(x/CELL),u=(x+.5-col*CELL)/CELL;
      const nw=grid[row][col],ne=grid[row][col+1],sw=grid[row+1][col],se=grid[row+1][col+1];
      const index=(y*SIZE+x)*2;
      for(let axis=0;axis<2;axis++){
        const top=nw[axis]+(ne[axis]-nw[axis])*u,bottom=sw[axis]+(se[axis]-sw[axis])*u;
        pixels[index+axis]=top+(bottom-top)*v;
      }
    }
  }
  const [xs,ys]=[0,1].map(axis=>grid.flat().map(point=>point[axis]));
  return {pixels,box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
}

async function sampleSheet(sheet:Sheet,bbox:Bounds,signal?:AbortSignal){
  const {first,overviews}=await raster(sheet);
  signal?.throwIfAborted();
  const target=(bbox[2]-bbox[0])/SIZE;
  const image=overviews.find(item=>item.getResolution(first)[0]<=target)??first;
  const [ox,oy]=first.getOrigin(),[rx,ry]=image.getResolution(first);
  const x0=Math.max(0,Math.floor((bbox[0]-ox)/rx)),x1=Math.min(image.getWidth(),Math.ceil((bbox[2]-ox)/rx));
  const y0=Math.max(0,Math.floor((bbox[3]-oy)/ry)),y1=Math.min(image.getHeight(),Math.ceil((bbox[1]-oy)/ry));
  if(x1<=x0||y1<=y0)return;
  const [gray,alpha]=await image.readRasters({window:[x0,y0,x1,y1],samples:[0,1],pool,signal});
  return {gray,alpha,ox,oy,rx,ry,x0,x1,y0,y1};
}

export async function readEbroTile(z:number,x:number,y:number,signal?:AbortSignal){
  const bbox=tileBounds(z,x,y);
  const rgba=new Uint8ClampedArray(SIZE*SIZE*4);
  const sheets=manifest.sheets.filter(sheet=>intersects(bbox,sheet.mercatorBounds));
  if(!sheets.length)return rgba;
  const native=nativePixels(bbox);
  const rasters=await Promise.all(sheets.filter(sheet=>intersects(native.box,sheet.bounds))
    .map(sheet=>sampleSheet(sheet,native.box,signal)));
  signal?.throwIfAborted();
  for(const sample of rasters){
    if(!sample)continue;
    const {gray,alpha,ox,oy,rx,ry,x0,x1,y0,y1}=sample;
    for(let i=0;i<rgba.length/4;i++){
      const col=Math.floor((native.pixels[i*2]-ox)/rx),row=Math.floor((native.pixels[i*2+1]-oy)/ry);
      if(col<x0||col>=x1||row<y0||row>=y1)continue;
      const k=(row-y0)*(x1-x0)+col-x0, j=i*4;
      if(alpha[k]<=rgba[j+3])continue;
      rgba[j]=rgba[j+1]=rgba[j+2]=gray[k];
      rgba[j+3]=alpha[k];
    }
  }
  return rgba;
}

export async function ebroTileImage(z:number,x:number,y:number,signal:AbortSignal){
  const pixels=await readEbroTile(z,x,y,signal);
  const canvas=new OffscreenCanvas(SIZE,SIZE);
  canvas.getContext('2d')!.putImageData(new ImageData(pixels,SIZE,SIZE),0,0);
  return (await canvas.convertToBlob({type:'image/png'})).arrayBuffer();
}
