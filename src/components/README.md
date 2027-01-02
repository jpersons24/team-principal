# Components

Interface pieces shared between screens: campus map, race day and reports.

`three` holds what the 3D scenes share: whether the device can show them
(`support.ts`), the canvas with its effects (`stage.tsx`) and a kit that merges
small shapes (`kit.ts`). The 3D code is loaded only on devices that show it.
Until a scene is ready its place is dark, and the rooms load while the player is
on the campus. The drawings in `campus` are for slow devices and those without a
graphics card. Reduced motion gets a still 3D picture.

`campus-3d` is the campus in 3D. `layout.ts` says where everything stands. The
page `/campus` has every sky and level within reach.

`rooms-3d` has the other rooms: a file for each of them, and the people and the
racing car they share. `campus/room.tsx` shows a room, in 3D or drawn.

`simulator` is the drivers' room in 3D, shown in their building. The page
`/simulator` has every circuit within reach.

Neither page exists on the live site.
