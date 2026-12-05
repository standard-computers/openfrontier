import { useMemo, useState, useCallback, useEffect, useRef, useLayoutEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { WorldMap, Position, Market } from '@/types/game';
import { getFitZoom } from '@/lib/fullMapFit';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface FullMapModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  map: WorldMap;
  playerPosition: Position;
  userColor: string;
  userId: string;
  markets?: Market[];
}

const TILE_COLORS: Record<string, string> = {
  grass: '#4ade80',
  water: '#3b82f6',
  sand: '#fbbf24',
  stone: '#6b7280',
  dirt: '#92400e',
  forest: '#16a34a',
  snow: '#f1f5f9',
  swamp: '#65a30d',
  lava: '#ef4444',
  ice: '#7dd3fc',
  mountain: '#4b5563',
  jungle: '#15803d',
};

const FullMapModal = ({ 
  open, 
  onOpenChange, 
  map, 
  playerPosition, 
  userColor, 
  userId, 
  markets = [] 
}: FullMapModalProps) => {
  const [zoom, setZoom] = useState(1);

  const MIN_ZOOM = 0.25, MAX_ZOOM = 12;
  const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // Point (in viewport px) to keep stationary after the next zoom render
  const anchorRef = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  // Center the map in the window after the next zoom render
  const centerRef = useRef(false);
  const fitToWindowRef = useRef<() => void>(() => {});

  const zoomAt = useCallback((next: number, px?: number, py?: number) => {
    const el = viewportRef.current;
    const cur = zoomRef.current;
    const z = clampZoom(next);
    if (!el || z === cur) return;
    const ax = px ?? el.clientWidth / 2;
    const ay = py ?? el.clientHeight / 2;
    // Content coordinate under the anchor, in unzoomed units
    anchorRef.current = { px: ax, py: ay, cx: (el.scrollLeft + ax) / cur, cy: (el.scrollTop + ay) / cur };
    zoomRef.current = z;
    setZoom(z);
  }, []);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const a = anchorRef.current;
    if (a) {
      el.scrollLeft = a.cx * zoom - a.px;
      el.scrollTop = a.cy * zoom - a.py;
      anchorRef.current = null;
      return;
    }
    if (centerRef.current) {
      centerRef.current = false;
      el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
      el.scrollTop = Math.max(0, (el.scrollHeight - el.clientHeight) / 2);
    }
  }, [zoom]);

  const handleZoomIn = useCallback(() => zoomAt(zoomRef.current * 1.25), [zoomAt]);
  const handleZoomOut = useCallback(() => zoomAt(zoomRef.current / 1.25), [zoomAt]);
  const handleResetZoom = useCallback(() => fitToWindowRef.current(), []);

  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = viewportEl;
    if (!el) return;
    viewportRef.current = el;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const rect = el.getBoundingClientRect();
      zoomAtRef.current(zoomRef.current * Math.exp(-dy * 0.002), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [viewportEl]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;
    dragRef.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current, d = dragRef.current;
    if (!el || !d) return;
    el.scrollLeft = d.left - (e.clientX - d.x);
    el.scrollTop = d.top - (e.clientY - d.y);
  };
  const onPointerUp = () => { dragRef.current = null; };

  const mapData = useMemo(() => {
    const maxSize = 600;
    const scale = Math.max(1, Math.ceil(Math.max(map.width, map.height) / maxSize));
    const scaledWidth = Math.ceil(map.width / scale);
    const scaledHeight = Math.ceil(map.height / scale);
    
    const canvas = document.createElement('canvas');
    canvas.width = scaledWidth;
    canvas.height = scaledHeight;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return null;

    // Track claimed regions for border drawing
    const claimedTiles: Map<string, { x: number; y: number; claimedBy: string }[]> = new Map();

    // Draw base tiles
    for (let y = 0; y < map.height; y += scale) {
      for (let x = 0; x < map.width; x += scale) {
        const tile = map.tiles[y]?.[x];
        if (tile) {
          ctx.fillStyle = TILE_COLORS[tile.type] || '#888';
          ctx.fillRect(Math.floor(x / scale), Math.floor(y / scale), 1, 1);
          
          // Track claimed tiles
          if (tile.claimedBy) {
            if (!claimedTiles.has(tile.claimedBy)) {
              claimedTiles.set(tile.claimedBy, []);
            }
            claimedTiles.get(tile.claimedBy)!.push({ 
              x: Math.floor(x / scale), 
              y: Math.floor(y / scale), 
              claimedBy: tile.claimedBy 
            });
          }
        }
      }
    }

    // Draw claimed territory outlines
    claimedTiles.forEach((tiles, claimerId) => {
      const color = claimerId === userId ? userColor : '#a855f7';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      
      const tileSet = new Set(tiles.map(t => `${t.x},${t.y}`));
      
      tiles.forEach(({ x, y }) => {
        // Draw border on edges that don't have adjacent claimed tiles from same owner
        if (!tileSet.has(`${x},${y - 1}`)) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 1, y);
          ctx.stroke();
        }
        if (!tileSet.has(`${x},${y + 1}`)) {
          ctx.beginPath();
          ctx.moveTo(x, y + 1);
          ctx.lineTo(x + 1, y + 1);
          ctx.stroke();
        }
        if (!tileSet.has(`${x - 1},${y}`)) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 1);
          ctx.stroke();
        }
        if (!tileSet.has(`${x + 1},${y}`)) {
          ctx.beginPath();
          ctx.moveTo(x + 1, y);
          ctx.lineTo(x + 1, y + 1);
          ctx.stroke();
        }
      });
    });

    return {
      dataUrl: canvas.toDataURL(),
      scaledWidth,
      scaledHeight,
      scale,
    };
  }, [map, userId, userColor]);

  // Show the whole world in the window: used when it opens and by the reset button.
  const fitToWindow = useCallback(() => {
    const el = viewportRef.current;
    if (!el || !mapData) return;
    const z = getFitZoom(el.clientWidth, el.clientHeight, mapData.scaledWidth, mapData.scaledHeight, MIN_ZOOM, MAX_ZOOM);
    anchorRef.current = null;
    centerRef.current = true;
    zoomRef.current = z;
    setZoom(z);
  }, [mapData]);

  fitToWindowRef.current = fitToWindow;

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => fitToWindowRef.current());
    return () => cancelAnimationFrame(id);
  }, [open]);

  if (!mapData) return null;

  const playerX = playerPosition.x / mapData.scale;
  const playerY = playerPosition.y / mapData.scale;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-none w-screen h-screen p-2 gap-2 flex flex-col rounded-none sm:rounded-none">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
          <DialogTitle>World Map</DialogTitle>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={handleZoomOut}>
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-xs text-muted-foreground w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={handleZoomIn}>
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={handleResetZoom}>
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>
        <div 
          ref={setViewportEl}
          className="relative overflow-auto flex-1 min-h-0 cursor-grab active:cursor-grabbing touch-none bg-background"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div 
            className="relative origin-top-left"
            style={{ 
              width: mapData.scaledWidth * zoom, 
              height: mapData.scaledHeight * zoom,
            }}
          >
            <img 
              src={mapData.dataUrl} 
              alt="Full Map"
              draggable={false}
              className="w-full h-full select-none"
              style={{ imageRendering: 'pixelated' }}
            />
            
            {/* Player indicator */}
            <div 
              className="absolute rounded-full border-2 border-white animate-pulse"
              style={{ 
                backgroundColor: userColor,
                width: Math.max(6, 12 * zoom),
                height: Math.max(6, 12 * zoom),
                left: playerX * zoom - Math.max(3, 6 * zoom),
                top: playerY * zoom - Math.max(3, 6 * zoom),
                boxShadow: `0 0 8px ${userColor}`,
              }}
            />

            {/* Market indicators */}
            {markets.map((market) => (
              <div
                key={market.id}
                className="absolute flex items-center justify-center"
                style={{
                  left: ((market.position.x + 0.5) / mapData.scale) * zoom - 8 * zoom,
                  top: ((market.position.y + 0.5) / mapData.scale) * zoom - 8 * zoom,
                  width: 16 * zoom,
                  height: 16 * zoom,
                  fontSize: 12 * zoom,
                }}
                title={market.name}
              >
                🏪
              </div>
            ))}
          </div>
        </div>
        
        {/* Legend */}
        <div className="flex gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <div 
              className="w-3 h-3 rounded-full border border-white"
              style={{ backgroundColor: userColor }}
            />
            <span>You</span>
          </div>
          <div className="flex items-center gap-1">
            <div 
              className="w-3 h-3 rounded border-2"
              style={{ borderColor: userColor, backgroundColor: 'transparent' }}
            />
            <span>Your Territory</span>
          </div>
          <div className="flex items-center gap-1">
            <div 
              className="w-3 h-3 rounded border-2"
              style={{ borderColor: '#a855f7', backgroundColor: 'transparent' }}
            />
            <span>Others' Territory</span>
          </div>
          <div className="flex items-center gap-1">
            <span>🏪</span>
            <span>Market</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FullMapModal;
