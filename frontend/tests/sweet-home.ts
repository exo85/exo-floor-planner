/** An invented house, written the way Sweet Home 3D writes its Home.xml. */
export const SMALL_HOME = `<?xml version='1.0'?>
<home version='7200' name='/home/somebody/home-of-somebody.sh3d' wallHeight='250.0'>
  <property name='com.eteks.sweethome3d.SweetHome3D.CatalogPaneDividerLocation' value='300'/>
  <environment groundColor='FFA8A8A8' skyColor='FFCCE4FC'/>
  <compass x='-100.0' y='50.0' diameter='100.0' northDirection='1.5707964' longitude='0.0408' latitude='0.9137' timeZone='Europe/Paris'/>
  <level id='level-1' name='Upstairs' elevation='280.0' floorThickness='30.0' height='240.0' elevationIndex='0'/>
  <level id='level-0' name='Downstairs' elevation='0.0' floorThickness='12.0' height='250.0' elevationIndex='0'/>
  <pieceOfFurniture id='p1' level='level-0' catalogId='eTeks#sofa' name='Sofa' x='150.0' y='60.0' width='200.0' depth='90.0' height='80.0' color='FF336699' creator='Somebody'/>
  <furnitureGroup id='g1' level='level-0' name='Dining set' x='300.0' y='300.0' width='160.0' depth='90.0' height='75.0'>
    <pieceOfFurniture id='p2' level='level-0' name='Table' x='300.0' y='300.0' width='160.0' depth='90.0' height='75.0'/>
  </furnitureGroup>
  <light id='p3' level='level-0' name='Ceiling light' x='250.0' y='200.0' elevation='220.0' width='40.0' depth='40.0' height='20.0' power='0.5'><lightSource x='0.5' y='0.5' z='0.5' color='FFFFFFFF'/></light>
  <pieceOfFurniture id='p4' level='level-0' name='Staircase' staircaseCutOutShape='M0,0 v1 h1 v-1 z' x='600.0' y='200.0' width='90.0' depth='280.0' height='280.0'/>
  <pieceOfFurniture id='p5' level='level-0' name='Dragon' x='400.0' y='100.0' width='60.0' depth='60.0' height='60.0'/>
  <doorOrWindow id='d1' level='level-0' catalogId='eTeks#door' name='Door' angle='1.5707964' x='500.0' y='300.0' width='90.0' depth='12.0' height='208.0' wallThickness='1.0' wallDistance='0.0' boundToWall='true'><sash xAxis='0.05' yAxis='0.5' width='0.9' startAngle='0.0' endAngle='-1.5707964'/></doorOrWindow>
  <doorOrWindow id='d2' level='level-0' catalogId='eTeks#window85x123' name='Window' x='200.0' y='0.0' elevation='88.0' width='91.0' depth='17.0' height='123.0'/>
  <wall id='w1' level='level-0' wallAtStart='w4' wallAtEnd='w2' xStart='0.0' yStart='0.0' xEnd='700.0' yEnd='0.0' height='250.0' thickness='20.0' pattern='hatchUp'/>
  <wall id='w2' level='level-0' xStart='700.0' yStart='0.0' xEnd='700.0' yEnd='400.0' height='250.0' thickness='20.0'/>
  <wall id='w3' level='level-0' xStart='700.0' yStart='400.0' xEnd='0.0' yEnd='400.0' height='250.0' thickness='20.0'/>
  <wall id='w4' level='level-0' xStart='0.0' yStart='400.0' xEnd='0.0' yEnd='0.0' height='250.0' thickness='20.0'/>
  <wall id='w5' level='level-0' xStart='500.0' yStart='10.0' xEnd='500.0' yEnd='390.0' height='250.0' thickness='10.0'/>
  <wall id='w6' level='level-1' xStart='0.0' yStart='0.0' xEnd='700.0' yEnd='0.0' height='240.0' thickness='20.0'/>
  <wall id='w7' level='level-1' xStart='700.0' yStart='0.0' xEnd='700.0' yEnd='400.0' height='240.0' thickness='20.0'/>
  <wall id='w8' level='level-1' xStart='700.0' yStart='400.0' xEnd='0.0' yEnd='400.0' height='240.0' thickness='20.0'/>
  <wall id='w9' level='level-1' xStart='0.0' yStart='400.0' xEnd='0.0' yEnd='0.0' height='240.0' thickness='20.0'/>
  <room id='r1' level='level-0' name='Living &amp; dining' areaVisible='true'><point x='10.0' y='10.0'/><point x='495.0' y='10.0'/><point x='495.0' y='390.0'/><point x='10.0' y='390.0'/></room>
  <room id='r2' level='level-0' name='Hall'><point x='505.0' y='10.0'/><point x='690.0' y='10.0'/><point x='690.0' y='390.0'/><point x='505.0' y='390.0'/><texture attribute='floorTexture' name='White tiles' width='60' height='60' image='1'/></room>
  <room id='r3' level='level-0' name='Terrace'><point x='0.0' y='410.0'/><point x='400.0' y='410.0'/><point x='400.0' y='700.0'/><point x='0.0' y='700.0'/></room>
  <label id='l1' level='level-0' x='10' y='10'><text>Remark</text></label>
</home>`;

/** A zip file like that of Sweet Home 3D, which writes the sizes behind the data. */
export function homeFile(
  files: Readonly<Record<string, string>>,
  pack?: (data: Uint8Array) => Uint8Array,
): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  const list: number[] = [];
  const n = (size: 2 | 4, ...values: number[]): number[] =>
    values.flatMap((v) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 0xff));
  const add = (to: number[], data: Iterable<number>): void => {
    for (const byte of data) to.push(byte);
  };
  for (const [name, text] of Object.entries(files)) {
    const plain = new TextEncoder().encode(text);
    const data = pack ? pack(plain) : plain;
    const label = new TextEncoder().encode(name);
    const start = bytes.length;
    const method = pack ? 8 : 0;
    add(bytes, [...n(4, 0x04034b50), ...n(2, 20, 0x808, method, 0, 0), ...n(4, 0, 0, 0)]);
    add(bytes, [...n(2, label.length, 0), ...label]);
    add(bytes, data);
    add(bytes, n(4, 0x08074b50, 0, data.length, plain.length));
    add(list, [...n(4, 0x02014b50), ...n(2, 20, 20, 0x808, method, 0, 0)]);
    add(list, [...n(4, 0, data.length, plain.length), ...n(2, label.length, 0, 0, 0, 0)]);
    add(list, [...n(4, 0, start), ...label]);
  }
  const count = Object.keys(files).length;
  const end = [
    ...n(4, 0x06054b50),
    ...n(2, 0, 0, count, count),
    ...n(4, list.length, bytes.length),
  ];
  return Uint8Array.from([...bytes, ...list, ...end, 0, 0]);
}
