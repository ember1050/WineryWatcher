/** Undoes the map's zoom, so a control on the map keeps its size on screen however far the map is zoomed. */
export const keepSize = (mapZoom = 1) => ({ zoom: 1 / mapZoom })
