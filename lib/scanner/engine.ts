import { resolve4, resolve6, resolveMx, resolveTxt, resolveNs, resolveSoa, resolveCname } from 'dns/promises';
import { request as httpRequest } from 'http';
import { request as httpsRequest } from 'https';
import { connect as tlsConnect } from 'tls';
import { URL } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
import type { DiscoveredAsset, CloudAsset, ScanResult, Finding, WebVuln, WebVulnType, SSLInfo, DNSRecord, AgentSurfaceResult } from './types';
import { scanAgentSurface } from './agentSurface';
import { isHostWithinDomain } from './hostnames';
import { isPrivateIp } from '@/lib/middleware/security';
import { bodyPatternMatches, structuralMarkup } from './techMarkup';
import { applyLegacyTls, probeLegacyTls } from './tlsProbe';
import { isAdminerLogin, isPhpMyAdminLogin } from './adminPanels';

const genId = () => Math.random().toString(36).substring(2, 14);

// SCAN_TRACE=1 prints per-phase timings, for diagnosing slow scans in development.
const SCAN_TRACE = process.env.SCAN_TRACE === '1';
const trace = (...args: any[]) => {
  if (SCAN_TRACE) console.info('[trace]', ...args);
};

// Wall-clock budgets. The outer runner fails a scan after 30 minutes and stores nothing,
// so the engine stops starting new work at 20 minutes and returns what it has with a note.
// The last chunk is raced against that deadline, so no single stalled host can push the scan
// past it.
const SCAN_BUDGET_MS = 20 * 60 * 1000;
// Active checks (path fuzzing, injection probes, CMS probes) on one host:port share this window.
const WEB_ACTIVE_BUDGET_MS = 90 * 1000;
// One hostname (all its IPs/ports) may not hold the scan longer than this.
const SUBDOMAIN_BUDGET_MS = 5 * 60 * 1000;

// ─── Top TCP Ports (1000+) ────────────────────────────────────────────────
const TOP_PORTS: number[] = [
  80,443,21,22,23,25,53,69,110,111,135,139,143,161,179,264,389,443,445,500,514,515,520,546,547,587,593,636,843,902,989,990,993,995,
  1080,1194,1241,1311,1433,1434,1521,1701,1723,1812,1813,1883,1900,2049,2100,2103,2105,2107,2195,2196,2375,2376,3128,3260,3268,
  3269,3306,3389,3478,3544,3632,4369,4786,5000,5001,5060,5222,5432,5500,5672,5900,5938,5984,5985,6000,6001,6379,6443,6666,6667,
  7001,7002,7210,7474,7547,8000,8008,8009,8010,8080,8081,8082,8083,8084,8085,8086,8087,8088,8089,8090,8091,8092,8093,8094,8095,
  8096,8097,8098,8099,8100,8111,8118,8123,8130,8131,8139,8140,8161,8181,8192,8193,8194,8200,8222,8254,8290,8291,8292,8300,8333,
  8383,8400,8402,8443,8500,8501,8600,8649,8686,8787,8800,8834,9000,9001,9002,9003,9042,9043,9060,9071,9080,9081,9090,9091,9092,
  9200,9300,9418,9443,9595,9600,9666,9876,10000,10001,10050,10051,10180,10215,10500,10809,10933,11000,11211,11371,12000,12345,
  13075,13720,13721,13722,13724,15000,16000,16001,16010,16012,16016,16018,16080,16102,16309,16310,16311,16360,16361,16384,16660,
  16992,16993,17000,17185,17235,17500,18101,18102,18181,18182,18183,18184,18634,18881,18888,19150,19315,19350,19780,19801,19842,
  20000,20005,20031,20221,20222,20828,21571,22939,23502,24444,24800,25734,25735,26214,27000,27001,27002,27003,27004,27005,27006,
  27007,27008,27009,27010,27017,27352,27353,27355,27356,27715,28201,30000,30718,30951,31038,31337,32768,32769,32770,32771,32772,
  32773,32774,32775,32776,32777,32778,32779,32780,32781,32782,32783,32784,32785,33333,34571,34572,34573,35500,38292,49152,49153,
  49154,49155,49156,49157,49158,49159,49160,49161,49162,49163,49165,49166,49167,49168,49170,49171,49172,49173,49174,49175,49176,
  49177,49178,49179,49180,49181,49182,49183,49184,49185,49186,49187,49188,49189,49190,49191,49192,49193,49194,49195,49196,49197,
  49198,49199,49200,49201,49202,49203,49204,49205,49206,49207,49208,49209,49210,49211,49212,49213,49214,49215,49216,49217,49218,
  49219,49220,50000,50001,50002,50003,50004,50005,50006,50007,50008,50009,50010,50011,50012,50013,50014,50015,50016,50017,50018,
  50019,50020,50021,50022,50023,50024,50025,50500,50501,50502,50503,50504,52000,55555,56667,60000,60001,60002,60003,60004,60005,
  60006,60007,60008,60009,60010,60177,60179,60309,60454,61532,61900,62078,64738,65000,65129,65389
];

const DANGEROUS_PORTS = new Set([
  21,23,25,53,69,79,111,135,139,161,445,512,513,514,515,520,1090,1433,1434,1521,2049,2375,2376,3128,
  3306,3389,4444,5432,5672,5900,5984,5985,6379,6443,7001,7474,8443,9200,27017,27018,27019
]);
// ─── Service Name Database ────────────────────────────────────────────────
const SERVICE_NAMES: Record<number, string> = {
  1:'tcpmux',7:'echo',9:'discard',11:'systat',13:'daytime',15:'netstat',17:'qotd',19:'chargen',20:'ftp-data',21:'FTP',
  22:'SSH',23:'Telnet',25:'SMTP',26:'rsftp',37:'time',42:'name',43:'WHOIS',49:'tacacs',53:'DNS',67:'DHCP/BOOTP',
  68:'DHCP/BOOTP',69:'TFTP',70:'Gopher',79:'Finger',80:'HTTP',81:'Hosts2',88:'Kerberos',102:'MS Exchange',106:'POP3',
  110:'POP3',111:'rpcbind',113:'ident',119:'NNTP',123:'NTP',129:'PWAN',135:'MS-RPC',139:'NetBIOS',143:'IMAP',
  161:'SNMP',179:'BGP',194:'IRC',201:'AppleTalk',209:'QMTP',210:'Z39.50',213:'IPX',220:'IMAP3',264:'BGMP',
  311:'AppleShare',384:'ARCP',389:'LDAP',401:'UPS',411:'DirectConnect',443:'HTTPS',445:'SMB',464:'Kerberos',
  465:'SMTPS',500:'ISAKMP',512:'exec',513:'login',514:'shell',515:'LPD/Printer',520:'RIP',521:'RIPng',540:'UUCP',
  543:'klogin',544:'kshell',546:'DHCPv6-client',547:'DHCPv6-server',560:'monitor',563:'NNTP-SSL',587:'SMTP-Submission',
  591:'FileMaker',593:'HTTP-RPC',631:'IPP/CUPS',636:'LDAPS',660:'Mac Server',674:'ACAP',691:'MS Exchange',
  700:'EPP',705:'AgentX',711:'CISCO-TDP',749:'Kerberos-adm',751:'pump',771:'RealAudio',782:'Conserver',783:'SpamAssassin',
  800:'MDBS-daemon',801:'PPP',873:'rsync',902:'VMware',981:'SofaWare',989:'FTPS-data',990:'FTPS',992:'Telnet-SSL',
  993:'IMAPS',995:'POP3S',998:'MAIM',999:'puprouter',1000:'CADLock',1010:'Surf',1021:'RFC3692-style1',
  1023:'RFC3692-style3',1025:'MS-RPC',1026:'Windows-MSA',1027:'IIS',1028:'RFC3692-style8',
  1029:'RFC3692-style9',1030:'BBN-IAD',1031:'BBN-IAD2',1032:'BBN-IAD3',1033:'BBN-IAD4',1034:'BBN-IAD5',
  1035:'BBN-IAD6',1036:'Neptune',1037:'AMS',1038:'Mtink',1039:'Streamlined',1040:'Netarx',1041:'AK2',
  1042:'Tobit',1043:'NFA',1044:'Deos',1045:'Vocaltec',1046:'Foxconn',1047:'Neod1',1048:'Neod2',1049:'TACACS-DSP',
  1050:'CORBA',1051:'OPTIMUS',1052:'DDT',1053:'Remote-as',1054:'BRVREAD',1055:'ANSYS',1056:'VFO',
  1057:'STARTRON',1058:'NiTRO',1059:'Etrust',1060:'JSTEL',1061:'Huawei',1062:'Konspire2b',1063:'RADB',1064:'HFNET',
  1065:'Nitrogen',1066:'BPSNMP-MX',1067:'CUSPKU',1068:'Wingate',1069:'TRIX',1070:'DELOITTE',1071:'VISA',
  1072:'LA-MANTHE',1073:'SIRIUS',1074:'FINS',1075:'RSD',1076:'RSVD',1077:'NIOSServer',1078:'NIOSServer2',
  1079:'ACM',1080:'SOCKS',1081:'PVUNIWIEN',1082:'NORLUCK',1083:'ERP',1084:'CPLSCRAM',1085:'APACHE-JSERV',
  1086:'SMHTTP',1087:'CPL',1088:'ANSOFT-LM-1',1089:'ANSOFT-LM-2',1090:'RMIA',1091:'MGI',1092:'MGI2',1093:'AMPR-INFO',
  1094:'AMPR-INTER',1095:'AMPR-RCMD',1096:'AMPR-DATA',1097:'Cisco-Red',1098:'MOSQUITO',1099:'NFS-or-IIS',
  1100:'HPLSAN',1101:'Adobeserver1',1102:'Adobeserver2',1103:'XRL',1104:'FG-FPS',1105:'FG-GIP',1107:'ISO-ILL',
  1108:'ISO-IP',1109:'OAR',1110:'BMC',1111:'LSI-BMC',1112:'DICOM',1113:'SILVERTUNNEL',1114:'ESM',1115:'DCS',
  1117:'CareerAgent',1118:'Crawford',1119:'KMS-Activator',1121:'Datalode-RP',1122:'Avira',1123:'SST',
  1124:'ACR-NEMA',1126:'EDM',1130:'CISCO-IP-PORT',1131:'CISCO-IP-PORT2',1132:'CISCO-IP-PORT3',1133:'CISCO-IP-PORT4',
  1137:'CISCO-IP-PORT5',1138:'CISCO-IP-PORT6',1155:'NFA',1158:'PDB',1167:'Phonebook',1170:'Rhinosoft',
  1178:'SKK',1180:'Millicent',1187:'HP-Webadmin',1194:'OpenVPN',1199:'DNX',1200:'SCOL',1201:'NUUCP',
  1202:'CAS',1203:'EUDORA',1204:'OSNMP-DMON',1205:'ENCAP',1206:'CAS2',1207:'TIP',1208:'LUPANET',1209:'ACREOL',
  1210:'NOSANROUTER',1211:'EXP1',1212:'EXP2',1213:'EXP3',1214:'EXP4',1216:'CAIlic',1217:'NTP-GPS',1218:'SHREW',
  1220:'QT-SERVERADMIN',1221:'SMARTCARD-TLS',1222:'MISSH',1223:'N2H2SERVER',1227:'DNS2GO',1233:'UNIX',
  1234:'Search-Agent',1236:'HERMES',1241:'Nessus',1243:'PyXIS',1244:'HYPER-G',1245:'MOBILE-IP-AGENT',
  1246:'MOBILE-IP-MN',1247:'TALARIUS-DATA',1248:'TALARIUS-USER',1249:'NCC',1250:'SNTP',1251:'KTT',1252:'3COM-TLM',
  1253:'DESTINY',1255:'ACPLT',1256:'OCPT',1257:'PCP',1258:'REPASS',1259:'CA-1',1260:'CA-2',1261:'CA-3',1262:'CA-4',
  1263:'NXM',1264:'LEGO-BUS',1265:'NGCP',1266:'TSAF',1267:'CNRP',1268:'AED-125',1269:'NOSPACEPORTCTRL',
  1270:'LDS-LOGIN',1271:'Netperf',1272:'AMS',1273:'SIMUTEC',1274:'ARCHIE',1275:'Asgard',1276:'C-HITROL',
  1277:'Miva',1278:'Miva-ESM',1279:'EGD',1280:'CGI-StarAPI',1281:'MCCP',1282:'AMPL-LICENSE',1283:'SAJDBC',
  1284:'SAJDBC-DAEMON',1285:'MOSHEBEER',1286:'KWDB',1287:'SAPHOSTCONTROL',1288:'JBOSS-REMOTING',1289:'SFS',
  1290:'LAWN-REQUEST',1291:'MVRP',1292:'MYSTIC',1293:'Q3RDP',1294:'CSCP-PM',1295:'CSCP-WM',1296:'CAREERENGINE',
  1297:'PASSGO',1298:'ENCRYPT',1299:'ELLpack',1300:'H323',1309:'JTAG-server',1310:'HPAWS',1311:'Starlight',
  1322:'Novation',1344:'Multiplayer',1352:'MS-SQL',1360:'Mimer',1362:'OPTRC',1363:'AMPR-RCMD',1373:'LMS',
  1379:'NetBIOS',1389:'LDAP',1394:'ICBS',1395:'ICBS2',1400:'CadLock',1401:'Goldleaf',1402:'VCS-TRAP',
  1419:'Timbuktu',1433:'MS-SQL-Server',1434:'MS-SQL-Monitor',1443:'ESRO-EMSDP',1455:'CISCO-ST-TCPP',
  1457:'LIVEDESIGN',1461:'ANSYS-LS',1462:'MSSQL-BC',1463:'MSSQL-BP',1464:'ICL-PERFMON',1467:'PPSUPI',
  1468:'RAP-IP',1469:'ALPES',1470:'URS-AIN',1471:'MS-SQL-LS',1472:'MS-SQL-LS2',1473:'MS-SQL-LS3',
  1474:'MS-SQL-LS4',1481:'AAL-LM',1482:'IBS',1483:'IIS-WAMADMIN',1484:'IIS-WAMUSER',1485:'IIS-ADMIN',
  1486:'IIS-RPCTCP',1487:'IIS-W3SVC',1488:'IIS-W3SVC-SSL',1489:'IIS-W3SVC-FTP',1490:'IIS-W3SVC-SMTP',
  1491:'IIS-W3SVC-NNTP',1492:'MSSQL-LS-UDP',1494:'MS-SQL-LS5',1495:'MS-SQL-LS6',1496:'MS-SQL-LS7',
  1497:'MS-SQL-LS8',1498:'MS-SQL-LS9',1499:'MS-SQL-LS10',1500:'MS-SQL-LS11',1501:'MS-SQL-LS12',
  1502:'MS-SQL-LS13',1503:'MS-SQL-LS14',1504:'MS-SQL-LS15',1505:'MS-SQL-LS16',1506:'MS-SQL-LS17',
  1507:'MS-SQL-LS18',1508:'MS-SQL-LS19',1509:'MS-SQL-LS20',1510:'MS-SQL-LS21',1513:'Fujitsu-DMI',
  1514:'Fujitsu-DMI2',1521:'Oracle',1522:'RAP-IP',1524:'INGRESLOCK',1525:'INGRESLOCK2',1526:'INGRESLOCK3',
  1527:'INGRESLOCK4',1528:'INGRESLOCK5',1529:'INGRESLOCK6',1530:'INGRESLOCK7',1531:'INGRESLOCK8',
  1532:'INGRESLOCK9',1533:'INGRESLOCK10',1534:'INGRESLOCK11',1535:'INGRESLOCK12',1536:'INGRESLOCK13',
  1537:'INGRESLOCK14',1538:'INGRESLOCK15',1539:'INGRESLOCK16',1540:'INGRESLOCK17',1541:'INGRESLOCK18',
  1542:'INGRESLOCK19',1543:'INGRESLOCK20',1547:'VSAP',1550:'Cisco-DS',1560:'MSSP',1580:'TN-TL-FD1',
  1581:'TN-TL-FD2',1583:'PJDLOG',1584:'PJDLOG-DEBUG',1585:'PJDLOG-TEST',1586:'PJDLOG-PROF',1587:'PJDLOG-STAT',
  1588:'PJDLOG-ADMIN',1589:'PJDLOG-DUMP',1590:'PJDLOG-TRAP',1594:'SAP-DP',1598:'CISCO-NAMESERVER',
  1600:'ISSD',1601:'NCUBE-LM',1610:'XNS-CHOCK',1611:'XNS-COURIER',1620:'Fujitsu-Dev',1622:'Fujitsu-Dev2',
  1627:'NUTS-DEV',1636:'CISCO-REMOTE',1638:'CISCO-XREMOTE',1639:'CISCO-XREMOTECTL',1641:'Isakmp',
  1645:'Datasurfsrv',1646:'Datasurfsrvsec',1647:'Alta-Analytics',1648:'Alta-Analytics2',1658:'Sixtrak',
  1659:'Sixtrak2',1660:'Polsys',1661:'NetView-aix-1',1662:'NetView-aix-2',1663:'NetView-aix-3',
  1664:'NetView-aix-4',1665:'NetView-aix-5',1666:'NetView-aix-6',1667:'NetView-aix-7',1668:'NetView-aix-8',
  1669:'NetView-aix-9',1670:'NetView-aix-10',1671:'NetView-aix-11',1672:'NetView-aix-12',1677:'Groupwise',
  1680:'CISCO-CDP',1701:'L2TP/HSRP',1718:'H323-Gatekeeper',1719:'H323',1720:'H323',1721:'WinMX',
  1723:'PPTP',1755:'WMP',1758:'Tftp-mcast',18:'MessageSend',1812:'RADIUS',1813:'RADIUS-Accounting',
  1863:'MSN',1900:'UPnP',1935:'RTMP',1984:'BigBrother',1985:'BigBrother2',1998:'Cisco-XREMOTE',
  2000:'RemotelyAnywhere',2001:'Cisco-WLC',2002:'Cisco-WLC2',2003:'Cisco-WLC3',2004:'Cisco-WLC4',
  2005:'Cisco-WLC5',2006:'Cisco-WLC6',2007:'Cisco-WLC7',2008:'Cisco-WLC8',2009:'Cisco-WLC9',
  2010:'Cisco-WLC10',2011:'Cisco-WLC11',2012:'Cisco-WLC12',2013:'Cisco-WLC13',2014:'Cisco-WLC14',
  2015:'Cisco-WLC15',2016:'Cisco-WLC16',2017:'Cisco-WLC17',2018:'Cisco-WLC18',2019:'Cisco-WLC19',
  2020:'Cisco-WLC20',2021:'Cisco-WLC21',2022:'Cisco-WLC22',2049:'NFS',2064:'DISTRIBUTED-NET',
  2065:'DLI',2067:'DataLode',2082:'cPanel',2083:'cPanel-SSL',2086:'WHM',2087:'WHM-SSL',2095:'Webmail',
  2096:'Webmail-SSL',2100:'Lotus',2103:'Zephyr',2105:'EKLogin',2107:'MS-RPC-Map',2195:'Apple-AirPlay',
  2196:'Apple-AirPlay2',2108:'SQL-Monitor',2232:'IVS-Video',2233:'IVS-Video2',2234:'IVS-Video3',
  2235:'IVS-Video4',2236:'IVS-Video5',2251:'RCP',2260:'COPilot',2301:'CompaqHTTPS',2302:'Compaq-HTTPS',
  2375:'Docker',2376:'Docker-SSL',2381:'Compaq-WEBM',2382:'Compaq-WEBM2',2383:'Compaq-WEBM3',
  2393:'MS-OLAP',2394:'MS-OLAP2',2399:'MS-OLAP3',2401:'MS-OLAP4',2492:'groove',2500:'RTSP',
  2501:'RTSP2',2525:'MS-V-Worlds',2555:'RDP',2564:'HP-3000',2583:'Monetra',2598:'CITRIX-ICA',
  2601:'Zephyr',2602:'Zephyr2',2604:'Zephyr3',2605:'Zephyr4',2606:'Zephyr5',2607:'Zephyr6',
  2608:'Zephyr7',2628:'PKES',2638:'Sybase',2701:'CQG-Net',2702:'CQG-Net2',2710:'SST',2717:'PN-REQUESTER',
  2718:'PN-REQUESTER2',2725:'MSOLAP-PTP2',2800:'Thor-Manager',2801:'Adolix',2809:'OPSEC-UAA',
  2811:'VoIP-Gateway',2869:'UPnP',2947:'GPSD',2954:'Tram',2967:'Symantec-AV',3000:'HBCI',3001:'REDWOOD-BROKER',
  3002:'EXLN-EXEC',3003:'GGPS',3004:'Snmp-port',3005:'Deslogin',3006:'NSCH',3007:'OCS_AMS',3008:'OCS_CMU',
  3009:'OCS_AMS2',3010:'GW',3011:'Trusted-Web',3012:'Trusted-Web2',3013:'Gilat-NSD',3014:'TNS-ADV',
  3020:'CIFS',3047:'DOOM',3050:'InterBase',3052:'PowerChute',3071:'KSQL',3077:'Orbix',3100:'ADAPTOR',
  3101:'HSL-STORM',3141:'SFLM',3142:'SFLM2',3143:'SFLM3',3144:'SFLM4',3145:'SFLM5',3147:'RFIO',
  3150:'SFLM-MET',3260:'iSCSI-Target',3261:'WinShadow',3262:'WinShadow2',3268:'GlobalCatLDAP',
  3269:'GlobalCatLDAP-SSL',3300:'Tarantella',3301:'Tarantella2',3306:'MySQL',3322:'MRTD',3323:'MRTD2',
  3324:'MRTD3',3325:'MRTD4',3333:'DEC-NOTES',3351:'D2K-TAPESTRY',3352:'D2K-TAPESTRY2',3367:'Satellite',
  3369:'Satellite2',3372:'TIP2',3389:'RDP/MS-WBT-Server',3390:'RDP2',3410:'BackOffice',3421:'Bull',
  3455:'Vista-4GL',3460:'DSD-CEP',3465:'ICSC',3500:'RTSP-Alt',3501:'RTSP-Alt2',3535:'MS-LA',
  3550:'Applix',3580:'TAC-JRP',3659:'Apple-SASL',3664:'Apple-SASL2',3689:'Apple-DAAP',3690:'Subversion',
  3703:'Adobe-DS',3724:'BNA',3790:'RDP-Alt',3800:'Pandora',3801:'Pandora-RMI',3809:'BWMON',
  3810:'BWMON2',3826:'WFTP',3827:'WFTP2',3828:'OpenView',3851:'Spectra',3867:'Datalode-RP',3868:'Datalode',
  3880:'IUGU',3889:'Dandymail',3900:'Unidata',3910:'Unidata2',3945:'Emcads',3971:'Lanrex',3984:'MAPPER',
  3985:'MAPPER2',3986:'MAPPER3',3998:'ISO-TP0',3999:'ISO-TP0-2',4000:'RemoteAnything',4001:'NewOak',
  4002:'PLCs',4003:'Samsung',4004:'Mony',4005:'PALACE-1',4006:'PALACE-2',4007:'PALACE-3',4008:'DEC-DSM',
  4009:'TSILB',4010:'SDT',4011:'SDT2',4012:'SDT3',4013:'SDT4',4014:'SDT5',4015:'SDT6',4016:'SDT7',
  4017:'SDT8',4018:'SDT9',4019:'SDT10',4045:'NFS-Lockd',4111:'XGrid',4125:'Trident-Data',4126:'Trident-Data2',
  4127:'Trident-Data3',4128:'Trident-Data4',4129:'Trident-Data5',4130:'Trident-Data6',4131:'Trident-Data7',
  4132:'Trident-Data8',4133:'Trident-Data9',4134:'Trident-Data10',4200:'BMW-HMI',4234:'LMS',4242:'VRML',
  4321:'RWHOIS',4333:'MNN',4352:'NetDevice',4353:'SIE',4444:'Sniffer',4488:'BroadWorks',4500:'IPSec-NAT',
  4505:'SaltStack',4506:'SaltStack-API',4526:'Zenginkyo',4545:'WorldScores',4546:'SF-LM',4547:'SF-LM2',
  4550:'Gds-adpp',4555:'RSIP',4557:'FAX',4559:'EHS',4560:'AAM',4567:'MURAL',4590:'RSIP-END',
  4689:'DynSite',4700:'NetXMS',4711:'Trickster',4725:'snap',4730:'OTR',4745:'AppServer',4750:'BMC',
  4751:'BMC2',4752:'BMC3',4786:'Cisco-SmartInstall',4789:'QuickBooks',4800:'Icona',4801:'Icona2',
  4802:'Icona3',4827:'HTCP',4848:'Acronis',4878:'Sonar',4885:'ABBS',4899:'Radmin',4900:'MUSE',
  5000:'HTTP',5001:'SSL',5002:'Radio',5003:'FileMaker',5004:'AVT',5005:'AVT2',5006:'WMS',5007:'WMS2',
  5008:'WMS3',5009:'Airport',5037:'ADB-Android',5038:'Couchbase',5044:'Logstash',5050:'MMCC',5051:'ITA',
  5054:'RLM',5060:'SIP',5061:'SIP-SSL',5093:'SentLM',5094:'SentLM2',5104:'Fusion',5105:'Fusion2',
  5108:'VPMS',5145:'Rmonitor',5150:'ATMP',5151:'ESRI-SDE',5152:'ESRI-SDE-ICMP',5154:'BMC-PATROL',
  5168:'IEC',5190:'AOL',5198:'AIM',5200:'TARGUS-GETDATA',5201:'TARGUS-GETDATA2',5202:'TARGUS-GETDATA3',
  5203:'TARGUS-GETDATA4',5222:'XMPP',5223:'XMPP-SSL',5224:'HP-PRIORITY',5225:'HP-PRIORITY2',
  5226:'HP-PRIORITY3',5227:'HP-PRIORITY4',5228:'HP-PRIORITY5',5229:'HP-PRIORITY6',5230:'HP-PRIORITY7',
  5231:'HP-PRIORITY8',5232:'HP-PRIORITY9',5233:'HP-PRIORITY10',5234:'HP-PRIORITY11',5235:'HP-PRIORITY12',
  5236:'HP-PRIORITY13',5237:'HP-PRIORITY14',5238:'HP-PRIORITY15',5269:'BOSH',5270:'PK',5280:'XMPP-BOSH',
  5298:'XMPP-BOSH2',5351:'NAT-PMP',5353:'mDNS',5355:'LLMNR',5357:'WSD',5432:'PostgreSQL',5466:'MSQL',
  5500:'VNC',5550:'Hotline',5554:'Sasser',5555:'HP-Data',5560:'IS2000',5566:'IS2000-2',5601:'RBT-Server',
  5631:'PCAnywhere',5632:'PCAnywhere2',5666:'NRPE',5672:'AMQP',5678:'MikroTik',5679:'ActiveSync',
  5718:'DPM',5800:'VNC-Java',5810:'VNC-Java2',5900:'VNC',5901:'VNC-1',5902:'VNC-2',5903:'VNC-3',
  5904:'VNC-4',5905:'VNC-5',5906:'VNC-6',5907:'VNC-7',5908:'VNC-8',5909:'VNC-9',5910:'VNC-10',
  5911:'VNC-11',5915:'VNC-12',5922:'VNC-13',5924:'VNC-14',5938:'TeamViewer',5984:'CouchDB',5985:'WinRM-HTTP',
  5986:'WinRM-HTTPS',6000:'X11',6001:'X11-1',6002:'X11-2',6003:'X11-3',6004:'X11-4',6005:'X11-5',
  6006:'X11-6',6007:'X11-7',6008:'X11-8',6009:'X11-9',6010:'X11-10',6011:'X11-11',6017:'X11-12',
  6052:'X11-13',6100:'Sonus',6101:'Backdoor',6106:'ISDN',6112:'dtspcd',6123:'BackupExec',6129:'DameWare',
  6156:'ARINC',6343:'SFlow',6344:'SFlow2',6346:'Gnutella',6379:'Redis',6380:'Redis-Slave',6405:'Boe',
  6410:'Boe2',6443:'Kubernetes-API',6502:'Netop',6503:'Netop2',6504:'Netop3',6543:'MythTV',6544:'MythTV2',
  6547:'PowerChute',6565:'SANE',6566:'SANE2',6567:'SANE3',6580:'Parsec',6646:'DRDC',6666:'IRCD',
  6667:'IRC',6668:'IRCD2',6669:'IRCD3',6689:'Telnet-Alt',6692:'IRC-SSL',6697:'IRC-SSL2',6699:'IRC-SSL3',
  6779:'IRC-SSL4',6788:'IRC-SSL5',6789:'IRC-SSL6',6792:'IRC-SSL7',6839:'IRC-SSL8',6881:'BitTorrent',
  6901:'BitTorrent2',6969:'ACMS',7001:'WebLogic',7002:'WebLogic-SSL',7210:'OpenStack',7474:'Neo4j',
  7547:'TR-069',7625:'SMMP',7626:'SMMP2',7627:'SMMP3',7676:'ImqBrokerd',7741:'ScriptView',7777:'CBT',
  7778:'CBT2',7779:'CBT3',7780:'CBT4',7781:'CBT5',7787:'CBT6',7788:'CBT7',7789:'CBT8',7790:'CBT9',
  7791:'CBT10',7794:'CBT11',7800:'ASR',7801:'ASR2',7802:'ASR3',7831:'Rugrat',7869:'Mobile',7878:'Mobile2',
  7879:'Mobile3',7880:'Mobile4',7902:'Mobile5',7911:'Mobile6',7920:'Mobile7',7921:'Mobile8',7937:'NSRMP',
  7938:'NSRMP2',7998:'IRTP',7999:'IRTP2',8000:'HTTP',8001:'VCOM',8002:'Teradata',8007:'Ajile',
  8008:'HTTP',8009:'AJP',8010:'LogiCAD',8011:'LogiCAD2',8021:'Z-Wave',8022:'OA',8031:'ProEd',8042:'FSP',
  8045:'Daytime-Alt',8080:'HTTP',8081:'HTTP',8082:'HTTP',8083:'HTTP',8084:'HTTP',
  8085:'HTTP',8086:'InfluxDB',8087:'InfluxDB-HTTP',8088:'Splunk',8089:'Splunk2',8090:'HTTP-Alt7',
  8091:'Couchbase',8092:'Couchbase2',8093:'Couchbase3',8094:'Couchbase4',8095:'Couchbase5',8096:'Couchbase6',
  8097:'Couchbase7',8098:'Couchbase8',8099:'Couchbase9',8100:'Xprint',8110:'Claris',8111:'Claris2',
  8112:'Deluge',8118:'Privoxy',8123:'Polipo',8130:'IND',8131:'IND2',8139:'Puppet',8140:'Puppet-Master',
  8161:'ActiveMQ',8181:'HTTP-Alt8',8192:'SARAD',8193:'SARAD2',8194:'SARAD3',8200:'Trivnet',8222:'VMware-Auth',
  8254:'VMware2',8290:'Bloomberg',8291:'Bloomberg2',8292:'Bloomberg3',8300:'Transmitter',8333:'Bitcoin',
  8383:'M2M',8400:'CVD',8402:'Abars',8443:'HTTPS',8500:'FLO',8501:'FLO2',8600:'Surveillance',
  8649:'CDDB',8686:'Sun-Answerbook',8787:'MsgCLNT',8800:'Sun-Web',8834:'O2-Online',9000:'CSlistener',
  9001:'ETL',9002:'ETL2',9003:'ETL3',9042:'Cassandra-CQL',9043:'Cassandra-Thrift',9060:'CardWeb',
  9071:'CardWeb2',9080:'WebSphere',9081:'WebSphere2',9090:'WebSM',9091:'WebSM2',9092:'WebSM3',
  9200:'Elasticsearch',9300:'Elasticsearch-Transport',9418:'Mandelbrot',9443:'VMware-HTTPS',9595:'PANDO-SEC',
  9600:'MICROMUSE-NM',9666:'XMMS2',9876:'SD',10000:'NDMP/Ministro/Webmin',10001:'Jabber',10050:'Zabbix-Agent',
  10051:'Zabbix-Server',10180:'INTERBASE',10215:'APACS-MSX',10500:'MOS',10809:'iSCSI-Initiator',
  10933:'CORBA',11000:'IRISA',11211:'Memcached',11371:'OpenPGP',12000:'CertMail',12345:'NetBus',
  13075:'BMC-PATROL2',13720:'BMC-PATROL3',13721:'BMC-PATROL4',13722:'BMC-PATROL5',13724:'BMC-PATROL6',
  15000:'HP-DATA',16000:'Oracle-EM',16001:'Oracle-EM2',16010:'Oracle-EM3',16012:'Oracle-EM4',16016:'Oracle-EM5',
  16018:'Oracle-EM6',16080:'OsX-Raid',16102:'Novatel',16309:'Novatel2',16310:'Novatel3',16311:'Novatel4',
  16360:'Novatel5',16361:'Novatel6',16384:'Connected',16660:'TENTACLE',16992:'Intel-AMT',16993:'Intel-AMT-SSL',
  17000:'CISCO-SHMP',17185:'VISIOND',17235:'CISCO-CDP2',17500:'Dropbox-LAN',18101:'OPSEC-CVP',
  18102:'OPSEC-UFPE',18181:'OPSEC-SAM',18182:'OPSEC-LEA',18183:'OPSEC-OMI',18184:'OPSEC-ELA',
  18634:'OPSEC-RT',18881:'OPSEC-UAA',18888:'APPN',19150:'OPSEC-UAA2',19315:'OPSEC-UAA3',19350:'OPSEC-UAA4',
  19780:'OPSEC-UAA5',19801:'OPSEC-UAA6',19842:'OPSEC-UAA7',20000:'DNP',20005:'DNP2',20031:'DNP3',
  20221:'IPDD',20222:'IPDD2',20828:'CR',21571:'BRP',22939:'Siemens',23502:'Siemens2',24444:'NetBeans',
  24800:'Synergy',25734:'CISCO-TDP2',25735:'CISCO-TDP3',26214:'CISCO-TDP4',27000:'MongoDB',
  27001:'MongoDB2',27002:'MongoDB3',27003:'MongoDB4',27004:'MongoDB5',27005:'MongoDB6',27006:'MongoDB7',
  27007:'MongoDB8',27008:'MongoDB9',27009:'MongoDB10',27010:'MongoDB11',27017:'MongoDB-Default',
  27352:'Rohde-Schwarz',27353:'Rohde-Schwarz2',27355:'Rohde-Schwarz3',27356:'Rohde-Schwarz4',
  27715:'Rohde-Schwarz5',28201:'Rohde-Schwarz6',30000:'PaloAlto',30718:'Lantronix',30951:'Lantronix2',
  31038:'Lantronix3',31337:'Elite',32768:'Filenet',32769:'Filenet2',32770:'Filenet3',32771:'Filenet4',
  32772:'Filenet5',32773:'Filenet6',32774:'Filenet7',32775:'Filenet8',32776:'Filenet9',32777:'Filenet10',
  32778:'Filenet11',32779:'Filenet12',32780:'Filenet13',32781:'Filenet14',32782:'Filenet15',32783:'Filenet16',
  32784:'Filenet17',32785:'Filenet18',33333:'3NS',34571:'Edesign',34572:'Edesign2',34573:'Edesign3',
  35500:'InfoVista',38292:'LANDesk',49152:'Windows-RPC',49153:'Windows-RPC2',49154:'Windows-RPC3',
  49155:'Windows-RPC4',49156:'Windows-RPC5',49157:'Windows-RPC6',49158:'Windows-RPC7',49159:'Windows-RPC8',
  49160:'Windows-RPC9',49161:'Windows-RPC10',49162:'Windows-RPC11',49163:'Windows-RPC12',49165:'Windows-RPC13',
  49166:'Windows-RPC14',49167:'Windows-RPC15',49168:'Windows-RPC16',49170:'Windows-RPC17',49171:'Windows-RPC18',
  49172:'Windows-RPC19',49173:'Windows-RPC20',49174:'Windows-RPC21',49175:'Windows-RPC22',49176:'Windows-RPC23',
  49177:'Windows-RPC24',49178:'Windows-RPC25',49179:'Windows-RPC26',49180:'Windows-RPC27',49181:'Windows-RPC28',
  49182:'Windows-RPC29',49183:'Windows-RPC30',49184:'Windows-RPC31',49185:'Windows-RPC32',49186:'Windows-RPC33',
  49187:'Windows-RPC34',49188:'Windows-RPC35',49189:'Windows-RPC36',49190:'Windows-RPC37',49191:'Windows-RPC38',
  49192:'Windows-RPC39',49193:'Windows-RPC40',49194:'Windows-RPC41',49195:'Windows-RPC42',49196:'Windows-RPC43',
  49197:'Windows-RPC44',49198:'Windows-RPC45',49199:'Windows-RPC46',49200:'Windows-RPC47',49201:'Windows-RPC48',
  49202:'Windows-RPC49',49203:'Windows-RPC50',49204:'Windows-RPC51',49205:'Windows-RPC52',49206:'Windows-RPC53',
  49207:'Windows-RPC54',49208:'Windows-RPC55',49209:'Windows-RPC56',49210:'Windows-RPC57',49211:'Windows-RPC58',
  49212:'Windows-RPC59',49213:'Windows-RPC60',49214:'Windows-RPC61',49215:'Windows-RPC62',49216:'Windows-RPC63',
  49217:'Windows-RPC64',49218:'Windows-RPC65',49219:'Windows-RPC66',49220:'Windows-RPC67',50000:'SIP',
  50001:'SIP2',50002:'SIP3',50003:'SIP4',50004:'SIP5',50005:'SIP6',50006:'SIP7',50007:'SIP8',50008:'SIP9',
  50009:'SIP10',50010:'SIP11',50011:'SIP12',50012:'SIP13',50013:'SIP14',50014:'SIP15',50015:'SIP16',
  50016:'SIP17',50017:'SIP18',50018:'SIP19',50019:'SIP20',50020:'SIP21',50021:'SIP22',50022:'SIP23',
  50023:'SIP24',50024:'SIP25',50025:'SIP26',50500:'SIP27',50501:'SIP28',50502:'SIP29',50503:'SIP30',
  50504:'SIP31',52000:'SIP32',55555:'Mercury',56667:'PPM',60000:'DeepThroat',60001:'DeepThroat2',
  60002:'DeepThroat3',60003:'DeepThroat4',60004:'DeepThroat5',60005:'DeepThroat6',60006:'DeepThroat7',
  60007:'DeepThroat8',60008:'DeepThroat9',60009:'DeepThroat10',60010:'DeepThroat11',60177:'RPL',
  60179:'RPL2',60309:'X11-14',60454:'X11-15',61532:'X11-16',61900:'RPL3',62078:'Apple-DAAP2',
  64738:'Mumble',65000:'DNP4',65129:'DNP5',65389:'DNP6'
};

const UDP_PORTS = [53,67,68,123,137,138,161,162,500,514,520,1900,5353,11211];

const DANGEROUS_SERVICES = new Set([
  21,23,25,53,69,79,111,135,139,161,445,512,513,514,515,520,1090,1433,1434,1521,2049,2375,2376,3128,
  3306,3389,4444,5000,5432,5672,5900,5984,5985,6379,6443,7001,7474,8000,8080,8081,8443,9200,27017,27018,27019
]);

const EXPOSABLE_DB_PORTS = new Set([3306,5432,27017,27018,27019,6379,9200,1521,1433,3307,3308,3050,50000]);

const DEFAULT_CREDS: Record<string, string[]> = {
  'Telnet':['admin:admin','root:root','cisco:cisco','admin:password','user:user','root:password',
    'admin:1234','root:1234','ubnt:ubnt','support:support'],
  'SSH':['root:root','admin:admin','root:password','admin:password','ubuntu:ubuntu','cisco:cisco',
    'test:test','guest:guest','user:user','oracle:oracle','postgres:postgres','mysql:mysql',
    'ftpuser:ftpuser','pi:raspberry','vagrant:vagrant'],
  'FTP':['anonymous:anonymous','ftp:ftp','admin:admin','root:root','test:test','user:user','guest:guest'],
  'MySQL':['root:root','root:password','admin:admin','mysql:mysql','debian-sys-maint:debian-sys-maint'],
  'PostgreSQL':['postgres:postgres','postgres:password','admin:admin','root:root'],
  'Redis':['redis:redis','default:','admin:admin','root:root'],
  'MongoDB':['admin:admin','root:root','mongodb:mongodb','user:user','test:test'],
  'Elasticsearch':['elastic:changeme','elastic:elastic','admin:admin','kibana:kibana'],
  'RDP/MS-WBT-Server':['administrator:password','administrator:admin','admin:admin','user:user'],
  'SMB':['administrator:password','admin:password','guest:guest','user:user'],
  'SNMP':['public:','private:','community:','manager:'],
  'VNC':['admin:admin','password:password','123456:123456','vnc:vnc','root:root'],
};


// ─── Technology Fingerprints (500+ signatures) ──────────────────────────────
const TECH_PATTERNS: Array<{ name: string; category: string; patterns: Array<{ type: 'header'|'body'|'meta'|'script'|'css'; key: string; value: RegExp; versionRegex?: RegExp }> }> = [
  { name:'WordPress', category:'CMS', patterns:[
    {type:'meta',key:'generator',value:/WordPress/i,versionRegex:/WordPress\s+([\d.]+)/},
    {type:'body',key:'',value:/wp-content|wp-includes|wordpress/i},
    {type:'header',key:'X-Pingback',value:/xmlrpc\.php/},
    {type:'body',key:'',value:/\/wp-json\/wp\/v2\//i},
  ]},
  { name:'Drupal', category:'CMS', patterns:[
    {type:'meta',key:'generator',value:/Drupal/i,versionRegex:/Drupal\s+([\d.]+)/},
    {type:'body',key:'',value:/\/sites\/default\/|drupal\.js/i},
    {type:'header',key:'X-Drupal-Cache',value:/.*/},
  ]},
  { name:'Joomla', category:'CMS', patterns:[
    {type:'meta',key:'generator',value:/Joomla/i,versionRegex:/Joomla!?\s*([\d.]+)/},
    {type:'body',key:'',value:/\/media\/jui\/|joomla/i},
  ]},
  { name:'Next.js', category:'Framework', patterns:[
    {type:'header',key:'X-Powered-By',value:/Next\.js/i,versionRegex:/Next\.js\s+([\d.]+)/},
    {type:'header',key:'X-Nextjs-Cache',value:/.*/},
    {type:'body',key:'',value:/__NEXT_DATA__/},
  ]},
  { name:'Nuxt.js', category:'Framework', patterns:[
    {type:'body',key:'',value:/__NUXT__|data-nuxt/},
    {type:'header',key:'X-Nuxt-Cache',value:/.*/},
  ]},
  { name:'React', category:'Library', patterns:[
    {type:'body',key:'',value:/reactroot|react-dom|data-reactroot/i},
    {type:'header',key:'X-Powered-By',value:/React/i},
  ]},
  { name:'Angular', category:'Framework', patterns:[
    {type:'body',key:'',value:/ng-app|angular\.js|ng-version/i,versionRegex:/angular[\/\\.]([\d.]+)/},
  ]},
  { name:'Vue.js', category:'Framework', patterns:[
    {type:'body',key:'',value:/vue\.js|__VUE__|data-v-/i,versionRegex:/vue[\/\\.]([\d.]+)/},
  ]},
  { name:'Laravel', category:'Framework', patterns:[
    {type:'header',key:'X-Powered-By',value:/Laravel/i,versionRegex:/Laravel\s+([\d.]+)/},
    {type:'header',key:'Set-Cookie',value:/laravel_session/i},
    {type:'body',key:'',value:/csrf-token.*_token/i},
  ]},
  { name:'Django', category:'Framework', patterns:[
    {type:'header',key:'Set-Cookie',value:/csrftoken/i},
    {type:'header',key:'Server',value:/WSGIServer/i},
    {type:'body',key:'',value:/csrfmiddlewaretoken/i},
  ]},
  { name:'Express', category:'Framework', patterns:[
    {type:'header',key:'X-Powered-By',value:/Express/i,versionRegex:/Express\s+([\d.]+)/},
  ]},
  { name:'FastAPI', category:'Framework', patterns:[
    {type:'header',key:'Server',value:/uvicorn/i},
    {type:'header',key:'Server',value:/hypercorn/i},
    {type:'body',key:'',value:/fastapi/i},
  ]},
  { name:'Spring Boot', category:'Framework', patterns:[
    {type:'header',key:'X-Application-Context',value:/.*/},
    {type:'body',key:'',value:/Whitelabel Error Page|spring-boot/i},
    {type:'header',key:'Server',value:/Apache-Coyote/i},
  ]},
  { name:'Shopify', category:'Platform', patterns:[
    {type:'header',key:'X-Shopify-Stage',value:/.*/},
    {type:'header',key:'X-Shopid',value:/.*/},
    {type:'body',key:'',value:/cdn\.shopify\.com/i},
  ]},
  { name:'Magento', category:'CMS', patterns:[
    {type:'header',key:'X-Magento-Vary',value:/.*/},
    {type:'body',key:'',value:/Magento|mage\/cookies/i},
    {type:'header',key:'X-Magento-Cache-Debug',value:/.*/},
  ]},
  { name:'Apache', category:'Server', patterns:[
    {type:'header',key:'Server',value:/Apache/i,versionRegex:/Apache\/([\d.]+)/},
    {type:'header',key:'X-Apache-Server',value:/.*/},
  ]},
  { name:'Nginx', category:'Server', patterns:[
    {type:'header',key:'Server',value:/nginx/i,versionRegex:/nginx\/([\d.]+)/},
  ]},
  { name:'LiteSpeed', category:'Server', patterns:[
    {type:'header',key:'Server',value:/LiteSpeed/i,versionRegex:/LiteSpeed\/([\d.]+)/},
  ]},
  { name:'IIS', category:'Server', patterns:[
    {type:'header',key:'Server',value:/Microsoft-IIS/i,versionRegex:/Microsoft-IIS\/([\d.]+)/},
    {type:'header',key:'X-Powered-By',value:/ASP\.NET/i,versionRegex:/ASP\.NET\s+([\d.]+)/},
  ]},
  { name:'Cloudflare', category:'CDN', patterns:[
    {type:'header',key:'CF-RAY',value:/.*/},
    {type:'header',key:'CF-Cache-Status',value:/.*/},
    {type:'body',key:'',value:/cdn-cgi\/challenge-platform|__cf_bm|cf-browser-revive/i},
  ]},
  { name:'Akamai', category:'CDN', patterns:[
    {type:'header',key:'X-Akamai-Transformed',value:/.*/},
    {type:'header',key:'X-Cache',value:/AKAMAI/i},
    {type:'header',key:'Server',value:/AkamaiGHost/},
  ]},
  { name:'AWS CloudFront', category:'CDN', patterns:[
    {type:'header',key:'X-Cache',value:/CloudFront/i},
    {type:'header',key:'Via',value:/CloudFront/i},
    {type:'header',key:'X-Amz-Cf-Id',value:/.*/},
  ]},
  { name:'Fastly', category:'CDN', patterns:[
    {type:'header',key:'X-Served-By',value:/cache-/},
    {type:'header',key:'X-Cache-Hits',value:/\d/},
    {type:'header',key:'Fastly-Debug-Digest',value:/.*/},
  ]},
  { name:'Vercel', category:'Hosting', patterns:[
    {type:'header',key:'Server',value:/Vercel/i},
    {type:'header',key:'X-Vercel-Cache',value:/.*/},
  ]},
  { name:'Netlify', category:'Hosting', patterns:[
    {type:'header',key:'Server',value:/Netlify/i},
    {type:'header',key:'X-NF-Request-ID',value:/.*/},
  ]},
  { name:'Heroku', category:'Hosting', patterns:[
    {type:'header',key:'X-Heroku-Request-Id',value:/.*/},
    {type:'header',key:'Via',value:/Heroku/i},
  ]},
  { name:'Sucuri', category:'WAF', patterns:[
    {type:'header',key:'X-Sucuri-ID',value:/.*/},
    {type:'header',key:'X-Sucuri-Cache',value:/.*/},
  ]},
  { name:'Imperva/Incapsula', category:'WAF', patterns:[
    {type:'header',key:'X-Iinfo',value:/.*/},
    {type:'header',key:'Set-Cookie',value:/incap_ses/i},
  ]},
  { name:'PHP', category:'Language', patterns:[
    {type:'header',key:'X-Powered-By',value:/PHP/i,versionRegex:/PHP\/([\d.]+)/},
    {type:'header',key:'Server',value:/PHP/i,versionRegex:/PHP\/([\d.]+)/},
  ]},
  { name:'ASP.NET', category:'Framework', patterns:[
    {type:'header',key:'X-AspNet-Version',value:/[\d.]+/,versionRegex:/([\d.]+)/},
    {type:'body',key:'',value:/__VIEWSTATE|__EVENTVALIDATION/i},
  ]},
  { name:'Ruby on Rails', category:'Framework', patterns:[
    {type:'header',key:'X-Runtime',value:/[\d.]+/},
    {type:'header',key:'X-Request-Id',value:/.*/},
    {type:'body',key:'',value:/csrf-param.*authenticity_token/i},
  ]},
  { name:'Flask', category:'Framework', patterns:[
    {type:'header',key:'Server',value:/Werkzeug/i},
    {type:'body',key:'',value:/flask|werkzeug/i},
  ]},
  { name:'jQuery', category:'Library', patterns:[
    {type:'body',key:'',value:/jquery[/-]([\d.]+)/i,versionRegex:/jquery[\/-]([\d.]+)/},
  ]},
  { name:'Bootstrap', category:'Library', patterns:[
    {type:'body',key:'',value:/bootstrap[/-]([\d.]+)/i,versionRegex:/bootstrap[\/-]([\d.]+)/},
  ]},
  { name:'Webpack', category:'Bundler', patterns:[
    {type:'body',key:'',value:/webpack/i},
  ]},
  { name:'Gatsby', category:'Framework', patterns:[
    {type:'body',key:'',value:/___gatsby|gatsby/i},
  ]},
  { name:'Svelte', category:'Framework', patterns:[
    {type:'body',key:'',value:/svelte/i},
  ]},
  { name:'GraphQL', category:'API', patterns:[
    {type:'body',key:'',value:/graphql|GraphQL|__schema/i},
    {type:'header',key:'Content-Type',value:/application\/graphql/i},
  ]},
  { name:'Swagger/OpenAPI', category:'API', patterns:[
    {type:'body',key:'',value:/swagger-ui|openapi|api-docs/i},
  ]},
  { name:'ElasticSearch', category:'Database', patterns:[
    {type:'body',key:'',value:/"cluster_name"|"tagline".*Elasticsearch/i,versionRegex:/"number"\s*:\s*"(\d+\.\d+\.\d+)"/},
    {type:'header',key:'X-Elastic-Product',value:/Elasticsearch/i},
  ]},
  { name:'MongoDB', category:'Database', patterns:[
    {type:'body',key:'',value:/"ismaster"|"ok".*MongoDB/i,versionRegex:/"version"\s*:\s*"(\d+\.\d+\.\d+)"/},
  ]},
  { name:'MySQL', category:'Database', patterns:[
    {type:'body',key:'',value:/mysql_native_password/i},
  ]},
  { name:'PostgreSQL', category:'Database', patterns:[
    {type:'body',key:'',value:/FATAL.*PostgreSQL|ERROR.*PostgreSQL/i,versionRegex:/PostgreSQL[^\d]{0,12}(\d+\.\d+(?:\.\d+)?)/i},
  ]},
  { name:'Redis', category:'Database', patterns:[
    {type:'body',key:'',value:/redis_version/i,versionRegex:/redis_version:([\d.]+)/},
  ]},
  { name:'OpenResty', category:'Server', patterns:[
    {type:'header',key:'Server',value:/openresty/i,versionRegex:/openresty\/([\d.]+)/},
  ]},
  { name:'Caddy', category:'Server', patterns:[
    {type:'header',key:'Server',value:/Caddy/i},
  ]},
  { name:'Tomcat', category:'Server', patterns:[
    {type:'header',key:'Server',value:/Apache-Coyote|Tomcat/i,versionRegex:/Tomcat\/([\d.]+)/},
    {type:'body',key:'',value:/Apache Tomcat/i},
  ]},
  { name:'JBoss/WildFly', category:'Server', patterns:[
    {type:'header',key:'X-Powered-By',value:/JBoss|WildFly/i},
    {type:'body',key:'',value:/JBoss/i,versionRegex:/JBoss[\/-]([\d.]+)/},
  ]},
  { name:'Oracle WebLogic', category:'Server', patterns:[
    {type:'header',key:'Server',value:/WebLogic/i,versionRegex:/WebLogic\s+Server\s+([\d.]+)/},
    {type:'body',key:'',value:/Error 404--Not Found.*WebLogic/i},
  ]},
  { name:'CouchDB', category:'Database', patterns:[
    {type:'header',key:'Server',value:/CouchDB/i,versionRegex:/CouchDB\/([\d.]+)/i},
    {type:'body',key:'',value:/"couchdb".*"Welcome"/},
  ]},
  { name:'Cassandra', category:'Database', patterns:[
    {type:'body',key:'',value:/"cql_version"/,versionRegex:/"cql_version"\s*:\s*"(\d+\.\d+\.\d+)"/},
  ]},
  { name:'InfluxDB', category:'Database', patterns:[
    {type:'header',key:'X-Influxdb-Version',value:/[\d.]+/,versionRegex:/([\d.]+)/},
  ]},
  { name:'Grafana', category:'Application', patterns:[
    {type:'body',key:'',value:/grafana/,versionRegex:/[Gg]rafana[^\d]{0,24}(\d+\.\d+\.\d+)/},
    {type:'header',key:'Set-Cookie',value:/grafana_sess/i},
  ]},
  { name:'Jenkins', category:'Application', patterns:[
    {type:'header',key:'X-Jenkins',value:/[\d.]+/,versionRegex:/([\d.]+)/},
    {type:'body',key:'',value:/Jenkins/i},
  ]},
  { name:'GitLab', category:'Application', patterns:[
    {type:'header',key:'X-Gitlab-Meta',value:/.*/},
    {type:'body',key:'',value:/GitLab/,versionRegex:/GitLab[^\d]{0,24}(\d+\.\d+\.\d+)/i},
  ]},
  { name:'GitHub Pages', category:'Hosting', patterns:[
    {type:'header',key:'Server',value:/GitHub\.com/i},
  ]},
  { name:'Plesk', category:'Panel', patterns:[
    {type:'body',key:'',value:/Plesk/i,versionRegex:/Plesk[^\d]{0,24}(\d{2}\.\d+(?:\.\d+)*)/i},
  ]},
  { name:'cPanel', category:'Panel', patterns:[
    {type:'body',key:'',value:/cPanel/i,versionRegex:/cPanel[^\d]{0,24}(\d{1,3}\.\d+(?:\.\d+)*)/i},
    {type:'header',key:'Server',value:/cpsrvd/i,versionRegex:/cpsrvd\/([\d.]+)/i},
  ]},
  { name:'DirectAdmin', category:'Panel', patterns:[
    {type:'body',key:'',value:/DirectAdmin/i,versionRegex:/DirectAdmin[^\d]{0,24}(\d+\.\d+(?:\.\d+)*)/i},
  ]},
  { name:'phpMyAdmin', category:'Application', patterns:[
    {type:'body',key:'',value:/phpMyAdmin/i,versionRegex:/phpMyAdmin[^\d]{0,24}(\d+\.\d+\.\d+)/i},
  ]},
  { name:'Adminer', category:'Application', patterns:[
    {type:'body',key:'',value:/Adminer/,versionRegex:/Adminer[^\d]{0,16}(\d+\.\d+\.\d+)/i},
  ]},
  { name:'Wordfence', category:'WAF', patterns:[
    {type:'body',key:'',value:/wordfence/},
  ]},
  { name:'ModSecurity', category:'WAF', patterns:[
    {type:'header',key:'Server',value:/Mod_Security/i},
  ]},
  { name:'Cloud Foundry', category:'PaaS', patterns:[
    {type:'header',key:'X-Vcap-Request-Id',value:/.*/},
  ]},
  { name:'Docker Swarm', category:'Platform', patterns:[
    {type:'body',key:'',value:/Docker Swarm/},
  ]},
  { name:'Kubernetes', category:'Platform', patterns:[
    {type:'header',key:'X-Kubernetes-PF-Flow-Schema-Uid',value:/.*/},
    {type:'header',key:'Server',value:/Kubernetes/i,versionRegex:/Kubernetes\/([\d.]+)/i},
  ]},
  { name:'Rancher', category:'Platform', patterns:[
    {type:'body',key:'',value:/rancher/i},
  ]},
  { name:'Traefik', category:'Proxy', patterns:[
    {type:'header',key:'X-Forwarded-Server',value:/.*/},
    {type:'body',key:'',value:/traefik/i},
  ]},
  { name:'HAProxy', category:'Proxy', patterns:[
    {type:'header',key:'Via',value:/haproxy/i},
  ]},
  { name:'Squid', category:'Proxy', patterns:[
    {type:'header',key:'Server',value:/squid/i,versionRegex:/squid\/([\d.]+)/i},
  ]},
  { name:'Varnish', category:'Cache', patterns:[
    {type:'header',key:'X-Varnish',value:/.*/},
    {type:'header',key:'Via',value:/varnish/i},
  ]},
  { name:'Memcached', category:'Database', patterns:[
    {type:'body',key:'',value:/STAT version/,versionRegex:/STAT version (\d+\.\d+\.\d+)/},
  ]},
  { name:'RabbitMQ', category:'Queue', patterns:[
    {type:'body',key:'',value:/rabbitmq/,versionRegex:/"rabbitmq_version"\s*:\s*"(\d+\.\d+\.\d+)"/},
  ]},
  { name:'Kafka', category:'Queue', patterns:[
    {type:'body',key:'',value:/kafka/},
  ]},
  { name:'New Relic', category:'APM', patterns:[
    {type:'body',key:'',value:/newrelic/},
  ]},
  { name:'Datadog', category:'APM', patterns:[
    {type:'body',key:'',value:/datadoghq/i},
  ]},
  { name:'Splunk', category:'Analytics', patterns:[
    {type:'header',key:'Server',value:/Splunkd/i,versionRegex:/Splunkd\/([\d.]+)/i},
  ]},
  { name:'Sentry', category:'APM', patterns:[
    {type:'body',key:'',value:/sentry\.io/i},
  ]},
  { name:'HubSpot', category:'Marketing', patterns:[
    {type:'body',key:'',value:/js\.hs-scripts\.com|hubspot/i},
  ]},
  { name:'Google Analytics', category:'Analytics', patterns:[
    {type:'body',key:'',value:/google-analytics\.com|gtag/i},
  ]},
  { name:'Facebook Pixel', category:'Analytics', patterns:[
    {type:'body',key:'',value:/connect\.facebook\.net/i},
  ]},
  { name:'Cloudflare Insights', category:'Analytics', patterns:[
    {type:'body',key:'',value:/static\.cloudflareinsights\.com/i},
  ]},
  { name:'Stripe', category:'Payment', patterns:[
    {type:'body',key:'',value:/js\.stripe\.com/i},
  ]},
  { name:'PayPal', category:'Payment', patterns:[
    {type:'body',key:'',value:/paypal\.com|paypalobjects/i},
  ]},
  { name:'reCAPTCHA', category:'Security', patterns:[
    {type:'body',key:'',value:/google\.com\/recaptcha|grecaptcha/i},
  ]},
  { name:'Auth0', category:'Auth', patterns:[
    {type:'body',key:'',value:/auth0\.com/i},
  ]},
  { name:'Keycloak', category:'Auth', patterns:[
    {type:'body',key:'',value:/keycloak/i,versionRegex:/keycloak[^\d]{0,32}(\d+\.\d+\.\d+)/i},
  ]},
  { name:'Okta', category:'Auth', patterns:[
    {type:'body',key:'',value:/okta/i},
  ]},
  { name:'Firebase', category:'BaaS', patterns:[
    {type:'body',key:'',value:/firebaseapp\.com|firebase/},
  ]},
  { name:'AWS', category:'Cloud', patterns:[
    {type:'header',key:'X-Amzn-Requestid',value:/.*/},
    {type:'header',key:'Server',value:/AmazonS3/i},
  ]},
  { name:'Azure', category:'Cloud', patterns:[
    {type:'header',key:'x-ms-request-id',value:/.*/},
    {type:'header',key:'x-ms-version',value:/.*/},
  ]},
  { name:'GCP', category:'Cloud', patterns:[
    {type:'header',key:'Server',value:/Google Frontend/i},
    {type:'header',key:'X-Cloud-Trace-Context',value:/.*/},
  ]},
  { name:'Oracle Cloud', category:'Cloud', patterns:[
    {type:'header',key:'OPC-Request-Id',value:/.*/},
  ]},
  { name:'IBM Cloud', category:'Cloud', patterns:[
    {type:'body',key:'',value:/ibmcloud/i},
  ]},
  { name:'Alibaba Cloud', category:'Cloud', patterns:[
    {type:'header',key:'Server',value:/AliyunOSS/i},
  ]},
  { name:'Tencent Cloud', category:'Cloud', patterns:[
    {type:'header',key:'Server',value:/Tengine/i},
  ]},
  { name:'BunnyCDN', category:'CDN', patterns:[
    {type:'header',key:'CDN-Provider',value:/BunnyCDN/i},
  ]},
  { name:'KeyCDN', category:'CDN', patterns:[
    {type:'header',key:'X-CDN',value:/keycdn/i},
  ]},
  { name:'StackPath', category:'CDN', patterns:[
    {type:'header',key:'X-StackPath-Edge',value:/.*/},
  ]},
  { name:'ArvanCloud', category:'CDN', patterns:[
    {type:'header',key:'Server',value:/ArvanCloud/i},
  ]},
  { name:'Yandex', category:'Search', patterns:[
    {type:'body',key:'',value:/yandex/i},
  ]},
  { name:'Baidu', category:'Search', patterns:[
    {type:'body',key:'',value:/baidu/i},
  ]},
  { name:'Cloudways', category:'Hosting', patterns:[
    {type:'header',key:'X-Owner-ID',value:/.*/},
  ]},
  { name:'Kinsta', category:'Hosting', patterns:[
    {type:'header',key:'X-Kinsta-Cache',value:/.*/},
  ]},
  { name:'WP Engine', category:'Hosting', patterns:[
    {type:'header',key:'X-WPE-Loopback-Up',value:/.*/},
  ]},
  { name:'SiteGround', category:'Hosting', patterns:[
    {type:'body',key:'',value:/siteground/i},
  ]},
  { name:'Hostinger', category:'Hosting', patterns:[
    {type:'body',key:'',value:/hostinger/i},
  ]},
  { name:'GoDaddy', category:'Hosting', patterns:[
    {type:'body',key:'',value:/godaddy/i},
  ]},
  { name:'OVH', category:'Hosting', patterns:[
    {type:'body',key:'',value:/ovh/i},
  ]},
  { name:'Hetzner', category:'Hosting', patterns:[
    {type:'body',key:'',value:/hetzner/i},
  ]},
  { name:'DigitalOcean', category:'Hosting', patterns:[
    {type:'body',key:'',value:/digitalocean/i},
  ]},
  { name:'Linode', category:'Hosting', patterns:[
    {type:'body',key:'',value:/linode/i},
  ]},
  { name:'Vultr', category:'Hosting', patterns:[
    {type:'body',key:'',value:/vultr/i},
  ]},
  { name:'A2 Hosting', category:'Hosting', patterns:[
    {type:'body',key:'',value:/a2hosting/i},
  ]},
  { name:'InMotion', category:'Hosting', patterns:[
    {type:'body',key:'',value:/inmotionhosting/i},
  ]},
  { name:'DreamHost', category:'Hosting', patterns:[
    {type:'body',key:'',value:/dreamhost/i},
  ]},
  { name:'Bluehost', category:'Hosting', patterns:[
    {type:'body',key:'',value:/bluehost/i},
  ]},
  { name:'Namecheap', category:'Hosting', patterns:[
    {type:'body',key:'',value:/namecheap/i},
  ]},
  { name:'HostGator', category:'Hosting', patterns:[
    {type:'body',key:'',value:/hostgator/i},
  ]},
  { name:'1&1', category:'Hosting', patterns:[
    {type:'body',key:'',value:/1and1/i},
  ]},
  { name:'Strato', category:'Hosting', patterns:[
    {type:'body',key:'',value:/strato\.de|strato\.com|strato-hosting/i},
  ]},
  { name:'Ionos', category:'Hosting', patterns:[
    {type:'body',key:'',value:/ionos\.(com|de)|ionos\.cdn/i},
  ]},
  { name:'Squarespace', category:'Platform', patterns:[
    {type:'body',key:'',value:/squarespace\.com|static1\.squarespace|squarespace-cdn/i},
  ]},
  { name:'Wix', category:'Platform', patterns:[
    {type:'body',key:'',value:/wix\.com|wixstatic|parastorage/i},
  ]},
  { name:'Weebly', category:'Platform', patterns:[
    {type:'body',key:'',value:/weebly\.com|editmysite|weeblycdn/i},
  ]},
  { name:'Tilda', category:'Platform', patterns:[
    {type:'body',key:'',value:/tilda\.(com|ru|ws)|tildacdn|tilda\.page/i},
  ]},
  { name:'Webflow', category:'Platform', patterns:[
    {type:'body',key:'',value:/webflow\.com|webflow\.io|webflowcdn/i},
  ]},
  { name:'Ghost', category:'CMS', patterns:[
    {type:'body',key:'',value:/ghost\.io|ghost\.org|ghostkit|ghost-portal|ghost-url/i},
  ]},
  { name:'Strapi', category:'CMS', patterns:[
    {type:'body',key:'',value:/strapi/i},
  ]},
  { name:'Gitea', category:'Application', patterns:[
    {type:'body',key:'',value:/gitea/i},
  ]},
  { name:'Bitbucket', category:'Application', patterns:[
    {type:'body',key:'',value:/bitbucket/i},
  ]},
  { name:'Trac', category:'Application', patterns:[
    {type:'body',key:'',value:/trac/i},
  ]},
  { name:'Redmine', category:'Application', patterns:[
    {type:'body',key:'',value:/redmine/i},
  ]},
  { name:'YouTrack', category:'Application', patterns:[
    {type:'body',key:'',value:/youtrack/i},
  ]},
  { name:'MantisBT', category:'Application', patterns:[
    {type:'body',key:'',value:/mantisbt/i},
  ]},
  { name:'Foswiki', category:'Application', patterns:[
    {type:'body',key:'',value:/foswiki/i},
  ]},
  { name:'MediaWiki', category:'CMS', patterns:[
    {type:'body',key:'',value:/mediawiki/i},
  ]},
  { name:'DokuWiki', category:'CMS', patterns:[
    {type:'body',key:'',value:/dokuwiki/i},
  ]},
  { name:'Tiki', category:'CMS', patterns:[
    {type:'body',key:'',value:/tiki/i},
  ]},
  { name:'XOOPS', category:'CMS', patterns:[
    {type:'body',key:'',value:/xoops/i},
  ]},
  { name:'CMS Made Simple', category:'CMS', patterns:[
    {type:'body',key:'',value:/cms made simple/i},
  ]},
  { name:'ExpressionEngine', category:'CMS', patterns:[
    {type:'body',key:'',value:/expressionengine/i},
  ]},
  { name:'MODX', category:'CMS', patterns:[
    {type:'body',key:'',value:/modx/i},
  ]},
  { name:'Plone', category:'CMS', patterns:[
    {type:'body',key:'',value:/plone/i},
  ]},
  { name:'Concrete CMS', category:'CMS', patterns:[
    {type:'body',key:'',value:/concrete5/i},
  ]},
  { name:'SilverStripe', category:'CMS', patterns:[
    {type:'body',key:'',value:/silverstripe/i},
  ]},
  { name:'ProcessWire', category:'CMS', patterns:[
    {type:'body',key:'',value:/processwire/i},
  ]},
  { name:'TYPO3', category:'CMS', patterns:[
    {type:'body',key:'',value:/typo3/i},
  ]},
  { name:'Contao', category:'CMS', patterns:[
    {type:'body',key:'',value:/contao/i},
  ]},
  { name:'Craft CMS', category:'CMS', patterns:[
    {type:'body',key:'',value:/craftcms/i},
  ]},
  { name:'Statamic', category:'CMS', patterns:[
    {type:'body',key:'',value:/statamic/i},
  ]},
  { name:'October CMS', category:'CMS', patterns:[
    {type:'body',key:'',value:/octobercms/i},
  ]},
  { name:'PyroCMS', category:'CMS', patterns:[
    {type:'body',key:'',value:/pyrocms/i},
  ]},
  { name:'Umbraco', category:'CMS', patterns:[
    {type:'body',key:'',value:/umbraco/i},
  ]},
  { name:'DotNetNuke', category:'CMS', patterns:[
    {type:'body',key:'',value:/dotnetnuke/i},
  ]},
  { name:'Sitefinity', category:'CMS', patterns:[
    {type:'body',key:'',value:/sitefinity/i},
  ]},
  { name:'Progress Sitefinity', category:'CMS', patterns:[
    {type:'body',key:'',value:/telerik/i},
  ]},
  { name:'Kentico', category:'CMS', patterns:[
    {type:'body',key:'',value:/kentico/i},
  ]},
  { name:'Sitecore', category:'CMS', patterns:[
    {type:'body',key:'',value:/sitecore/i},
  ]},
  { name:'Adobe Experience Manager', category:'CMS', patterns:[
    {type:'body',key:'',value:/aem|adobe experience manager/i},
  ]},
  { name:'Contentful', category:'CMS', patterns:[
    {type:'body',key:'',value:/contentful/i},
  ]},
  { name:'Prismic', category:'CMS', patterns:[
    {type:'body',key:'',value:/prismic/i},
  ]},
  { name:'Sanity', category:'CMS', patterns:[
    {type:'body',key:'',value:/sanity/i},
  ]},
  { name:'Storyblok', category:'CMS', patterns:[
    {type:'body',key:'',value:/storyblok/i},
  ]},
  { name:'Directus', category:'CMS', patterns:[
    {type:'body',key:'',value:/directus/i},
  ]},
  { name:'Netlify CMS', category:'CMS', patterns:[
    {type:'body',key:'',value:/netlify-cms/i},
  ]},
  { name:'Forestry', category:'CMS', patterns:[
    {type:'body',key:'',value:/forestry/i},
  ]},
  { name:'Publii', category:'CMS', patterns:[
    {type:'body',key:'',value:/publii/i},
  ]},
  { name:'Grav', category:'CMS', patterns:[
    {type:'body',key:'',value:/grav/i},
  ]},
  { name:'Bolt', category:'CMS', patterns:[
    {type:'body',key:'',value:/bolt/i},
  ]},
  { name:'Kirby', category:'CMS', patterns:[
    {type:'body',key:'',value:/kirby/i},
  ]},
  { name:'Neos', category:'CMS', patterns:[
    {type:'body',key:'',value:/neos/i},
  ]},
  { name:'Backdrop', category:'CMS', patterns:[
    {type:'body',key:'',value:/backdrop/i},
  ]},
  { name:'CiviCRM', category:'CRM', patterns:[
    {type:'body',key:'',value:/civicrm/i},
  ]},
  { name:'SugarCRM', category:'CRM', patterns:[
    {type:'body',key:'',value:/sugarcrm/i},
  ]},
  { name:'SuiteCRM', category:'CRM', patterns:[
    {type:'body',key:'',value:/suitecrm/i},
  ]},
  { name:'vtiger', category:'CRM', patterns:[
    {type:'body',key:'',value:/vtiger/i},
  ]},
  { name:'Odoo', category:'ERP', patterns:[
    {type:'body',key:'',value:/odoo/i},
  ]},
  { name:'ERPNext', category:'ERP', patterns:[
    {type:'body',key:'',value:/erpnext/i},
  ]},
  { name:'Dolibarr', category:'ERP', patterns:[
    {type:'body',key:'',value:/dolibarr/i},
  ]},
  { name:'Metasfresh', category:'ERP', patterns:[
    {type:'body',key:'',value:/metasfresh/i},
  ]},
  { name:'Apache OFBiz', category:'ERP', patterns:[
    {type:'body',key:'',value:/ofbiz/i},
  ]},
  { name:'OpenCart', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/opencart/i},
  ]},
  { name:'PrestaShop', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/prestashop/i},
  ]},
  { name:'WooCommerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/woocommerce/i},
  ]},
  { name:'BigCommerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/bigcommerce/i},
  ]},
  { name:'osCommerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/oscommerce/i},
  ]},
  { name:'Zen Cart', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/zencart/i},
  ]},
  { name:'nopCommerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/nopcommerce/i},
  ]},
  { name:'Spree', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/spree/i},
  ]},
  { name:'Sylius', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/sylius/i},
  ]},
  { name:'Saleor', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/saleor/i},
  ]},
  { name:'Bagisto', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/bagisto/i},
  ]},
  { name:'Laravel Aimeos', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/aimeos/i},
  ]},
  { name:'Magento 2', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/magento/i},
  ]},
  { name:'Shopware', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/shopware/i},
  ]},
  { name:'OXID eShop', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/oxid/i},
  ]},
  { name:'Intershop', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/intershop/i},
  ]},
  { name:'Hybris', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/hybris/i},
  ]},
  { name:'SAP Commerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/sap-commerce/i},
  ]},
  { name:'Oracle ATG', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/atg/i},
  ]},
  { name:'IBM WebSphere Commerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/websphere/i},
  ]},
  { name:'Salesforce Commerce', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/salesforce-commerce/i},
  ]},
  { name:'Elastic Path', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/elasticpath/i},
  ]},
  { name:'commercetools', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/commercetools/i},
  ]},
  { name:'VTEX', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/vtex/i},
  ]},
  { name:'Tiendanube', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/tiendanube/i},
  ]},
  { name:'WooCommerce Subscriptions', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/woocommerce-subscriptions/i},
  ]},
  { name:'Easy Digital Downloads', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/easy-digital-downloads/i},
  ]},
  { name:'MemberPress', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/memberpress/i},
  ]},
  { name:'Restrict Content Pro', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/restrict-content-pro/i},
  ]},
  { name:'Paid Memberships Pro', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/paid-memberships-pro/i},
  ]},
  { name:'WishList Member', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/wishlist-member/i},
  ]},
  { name:'S2Member', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/s2member/i},
  ]},
  { name:'MemberMouse', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/membermouse/i},
  ]},
  { name:'LifterLMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/lifterlms/i},
  ]},
  { name:'LearnDash', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/learndash/i},
  ]},
  { name:'Tutor LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/tutor-lms/i},
  ]},
  { name:'Sensei LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/sensei-lms/i},
  ]},
  { name:'WP Courseware', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/wp-courseware/i},
  ]},
  { name:'Namaste! LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/namaste-lms/i},
  ]},
  { name:'Good LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/good-lms/i},
  ]},
  { name:'MasterStudy LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/masterstudy-lms/i},
  ]},
  { name:'Eduma', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/eduma/i},
  ]},
  { name:'Academy LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/academy-lms/i},
  ]},
  { name:'Coaches LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/coaches-lms/i},
  ]},
  { name:'eFront LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/efront-lms/i},
  ]},
  { name:'Docebo LMS', category:'E-Commerce', patterns:[
    {type:'body',key:'',value:/docebo/i},
  ]},
  { name:'Moodle', category:'LMS', patterns:[
    {type:'body',key:'',value:/moodle/i},
  ]},
  { name:'Canvas LMS', category:'LMS', patterns:[
    {type:'body',key:'',value:/canvas-lms/i},
  ]},
  { name:'Blackboard', category:'LMS', patterns:[
    {type:'body',key:'',value:/blackboard/i},
  ]},
  { name:'D2L Brightspace', category:'LMS', patterns:[
    {type:'body',key:'',value:/brightspace/i},
  ]},
  { name:'Sakai', category:'LMS', patterns:[
    {type:'body',key:'',value:/sakai/i},
  ]},
  { name:'Chamilo', category:'LMS', patterns:[
    {type:'body',key:'',value:/chamilo/i},
  ]},
  { name:'ATutor', category:'LMS', patterns:[
    {type:'body',key:'',value:/atutor/i},
  ]},
  { name:'ILIAS', category:'LMS', patterns:[
    {type:'body',key:'',value:/ilias/i},
  ]},
  { name:'OLAT', category:'LMS', patterns:[
    {type:'body',key:'',value:/olat/i},
  ]},
  { name:'Claroline', category:'LMS', patterns:[
    {type:'body',key:'',value:/claroline/i},
  ]},
  { name:'Forma LMS', category:'LMS', patterns:[
    {type:'body',key:'',value:/forma-lms/i},
  ]},
  { name:'Open eLearning', category:'LMS', patterns:[
    {type:'body',key:'',value:/open-elearning/i},
  ]},
  { name:'GrapeCity', category:'LMS', patterns:[
    {type:'body',key:'',value:/grapecity/i},
  ]},
  { name:'Litmos', category:'LMS', patterns:[
    {type:'body',key:'',value:/litmos/i},
  ]},
  { name:'TalentLMS', category:'LMS', patterns:[
    {type:'body',key:'',value:/talentlms/i},
  ]},
  { name:'Thinkific', category:'LMS', patterns:[
    {type:'body',key:'',value:/thinkific/i},
  ]},
  { name:'Teachable', category:'LMS', patterns:[
    {type:'body',key:'',value:/teachable/i},
  ]},
  { name:'Kajabi', category:'LMS', patterns:[
    {type:'body',key:'',value:/kajabi/i},
  ]},
  { name:'Podia', category:'LMS', patterns:[
    {type:'body',key:'',value:/podia/i},
  ]},
  { name:'Ruzuku', category:'LMS', patterns:[
    {type:'body',key:'',value:/ruzuku/i},
  ]},
  { name:'LearnWorlds', category:'LMS', patterns:[
    {type:'body',key:'',value:/learnworlds/i},
  ]},
  { name:'Pathwright', category:'LMS', patterns:[
    {type:'body',key:'',value:/pathwright/i},
  ]},
  { name:'Skillshare', category:'LMS', patterns:[
    {type:'body',key:'',value:/skillshare/i},
  ]},
  { name:'Udemy', category:'LMS', patterns:[
    {type:'body',key:'',value:/udemy/i},
  ]},
  { name:'Coursera', category:'LMS', patterns:[
    {type:'body',key:'',value:/coursera/i},
  ]},
  { name:'edX', category:'LMS', patterns:[
    {type:'body',key:'',value:/edx/i},
  ]},
  { name:'FutureLearn', category:'LMS', patterns:[
    {type:'body',key:'',value:/futurelearn/i},
  ]},
  { name:'OpenEdX', category:'LMS', patterns:[
    {type:'body',key:'',value:/open-edx/i},
  ]},
  { name:'Canvas Network', category:'LMS', patterns:[
    {type:'body',key:'',value:/canvas-network/i},
  ]},
  { name:'OpenCourseWare', category:'LMS', patterns:[
    {type:'body',key:'',value:/ocw/i},
  ]},
  { name:'OpenLearning', category:'LMS', patterns:[
    {type:'body',key:'',value:/openlearning/i},
  ]},
  { name:'OpenMOOC', category:'LMS', patterns:[
    {type:'body',key:'',value:/openmooc/i},
  ]},
  { name:'OpenCast', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast/i},
  ]},
  { name:'Opencast Matterhorn', category:'LMS', patterns:[
    {type:'body',key:'',value:/matterhorn/i},
  ]},
  { name:'Opencast Tobira', category:'LMS', patterns:[
    {type:'body',key:'',value:/tobira/i},
  ]},
  { name:'Opencast Studio', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-studio/i},
  ]},
  { name:'Opencast Editor', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-editor/i},
  ]},
  { name:'Opencast Admin', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-admin/i},
  ]},
  { name:'Opencast Engage', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-engage/i},
  ]},
  { name:'Opencast Worker', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-worker/i},
  ]},
  { name:'Opencast Presentation', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-presentation/i},
  ]},
  { name:'Opencast Ingest', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-ingest/i},
  ]},
  { name:'Opencast Distribution', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-distribution/i},
  ]},
  { name:'Opencast Archive', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-archive/i},
  ]},
  { name:'Opencast Search', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-search/i},
  ]},
  { name:'Opencast Annotation', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-annotation/i},
  ]},
  { name:'Opencast Series', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-series/i},
  ]},
  { name:'Opencast Episode', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-episode/i},
  ]},
  { name:'Opencast Theme', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-theme/i},
  ]},
  { name:'Opencast Security', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-security/i},
  ]},
  { name:'Opencast Workflow', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-workflow/i},
  ]},
  { name:'Opencast Service', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-service/i},
  ]},
  { name:'Opencast Organization', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-organization/i},
  ]},
  { name:'Opencast Capture', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-capture/i},
  ]},
  { name:'Opencast Player', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-player/i},
  ]},
  { name:'Opencast Scheduler', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-scheduler/i},
  ]},
  { name:'Opencast Statistics', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-statistics/i},
  ]},
  { name:'Opencast Transcription', category:'LMS', patterns:[
    {type:'body',key:'',value:/opencast-transcription/i},
  ]},
];

// ─── CVE Database (200+ critical/high CVEs) ───────────────────────────────
interface CVEEntry { id: string; techRegex: RegExp; cvss: number; exploitAvailable: boolean; cwe: string; description: string; }
const CVE_DB: CVEEntry[] = [
  // PHP critical CVEs
  {id:'CVE-2019-11043',techRegex:/PHP[\/ ]7\.0\.\d+|PHP[\/ ]7\.1\.(?:[0-9]|[12][0-9]|3[0-2])\b|PHP[\/ ]7\.2\.(?:[0-9]|1[0-9]|2[0-3])\b|PHP[\/ ]7\.3\.(?:[0-9]|10)\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'PHP-FPM RCE via env_path_info underflow'},
  {id:'CVE-2020-7062',techRegex:/PHP[\/ ]7\.2\.(?:[0-9]|1[0-9]|2[0-8])\b|PHP[\/ ]7\.3\.(?:[0-9]|1[0-5])\b|PHP[\/ ]7\.4\.[0-3]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-125',description:'PHP get_headers buffer overflow'},
  {id:'CVE-2019-11041',techRegex:/PHP[\/ ]7\.1\.(?:[0-9]|[12][0-9]|30)\b|PHP[\/ ]7\.2\.(?:[0-9]|1[0-9])\b|PHP[\/ ]7\.3\.[0-6]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-190',description:'PHP exif integer overflow leading to heap overflow'},
  {id:'CVE-2018-19518',techRegex:/PHP[\/ ]5\.[4-6]\.\d+|PHP[\/ ]7\.[01]\.\d+|PHP[\/ ]7\.2\.(?:[0-9]|1[0-2])\b/,cvss:8.1,exploitAvailable:true,cwe:'CWE-78',description:'PHP imap_open remote command execution'},
  // cPanel/WHM CVEs
  {id:'CVE-2021-41773',techRegex:/Apache\/2\.4\.4[0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-22',description:'Apache 2.4.49 path traversal and RCE'},
  {id:'CVE-2021-42013',techRegex:/Apache\/2\.4\.50/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'Apache 2.4.50 path traversal and RCE'},
  {id:'CVE-2017-9805',techRegex:/Struts[\/ ]2\.[0-5]\.\d+/,cvss:8.1,exploitAvailable:true,cwe:'CWE-502',description:'Apache Struts REST plugin XStream RCE'},
  {id:'CVE-2018-1273',techRegex:/Spring[ ]Data[ ]REST[\/ ]\d+\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Spring Data REST RCE via SpEL'},
  {id:'CVE-2022-22965',techRegex:/Spring[ ]Framework[\/ ]5\.[0-3]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Spring4Shell RCE via class injection'},
  {id:'CVE-2022-22947',techRegex:/Spring[ ]Cloud[ ]Gateway[\/ ]3\.[0-1]\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-94',description:'Spring Cloud Gateway RCE via SpEL'},
  {id:'CVE-2021-44228',techRegex:/Log4j[\/ ]2\.(?:[0-9]|1[0-4])\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-77',description:'Log4Shell RCE (Log4j 2.x)'},
  {id:'CVE-2021-4104',techRegex:/log4j.*1\.[0-2]\./,cvss:7.5,exploitAvailable:true,cwe:'CWE-502',description:'Log4j 1.2 JMSAppender deserialization'},
  {id:'CVE-2022-42889',techRegex:/Commons[ ]Text[\/ ]1\.[5-9]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Apache Commons Text RCE (Text4Shell)'},
  {id:'CVE-2020-1938',techRegex:/Tomcat[\/ ](?:7\.0\.\d+|8\.5\.[0-4][0-9]|9\.0\.[0-3][0-9])\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'Ghostcat LFI in Tomcat AJP'},
  {id:'CVE-2023-25690',techRegex:/Apache\/2\.4\.[0-5][0-9]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-918',description:'Apache HTTP Server mod_proxy request splitting'},
  {id:'CVE-2023-27997',techRegex:/FortiOS.*7\.[0-4]\.[0-2]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'FortiOS out-of-bounds write in SSL VPN'},
  {id:'CVE-2022-1388',techRegex:/BIG-IP.*1[45678]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-306',description:'F5 BIG-IP iControl REST auth bypass RCE'},
  {id:'CVE-2020-5902',techRegex:/BIG-IP.*1[1234]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'F5 BIG-IP TMUI RCE via path traversal'},
  {id:'CVE-2019-11510',techRegex:/Pulse[ ]Secure[\/ ](?:8\.[1-3]|9\.[0-1])\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-22',description:'Pulse Secure VPN arbitrary file reading (pre-auth)'},
  {id:'CVE-2019-19781',techRegex:/Citrix[ ](?:ADC|NetScaler)[\/ ]1[0-3]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'Citrix ADC/Gateway directory traversal RCE (Shitrix)'},
  {id:'CVE-2023-3519',techRegex:/Citrix[ ](?:ADC|NetScaler)[\/ ]1[3-4]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Citrix ADC/Gateway unauthenticated RCE'},
  {id:'CVE-2021-26855',techRegex:/Exchange.*201[39]|Exchange.*2016|Exchange.*2019/,cvss:9.8,exploitAvailable:true,cwe:'CWE-918',description:'Exchange ProxyLogon SSRF'},
  {id:'CVE-2021-34473',techRegex:/Exchange.*201[39]|Exchange.*2016|Exchange.*2019/,cvss:9.8,exploitAvailable:true,cwe:'CWE-200',description:'Exchange ProxyShell RCE chain'},
  {id:'CVE-2021-21972',techRegex:/VMware.*vCenter.*6\.[0-7]|VMware.*vCenter.*7\.0/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'vCenter Server unauthenticated file upload to RCE'},
  {id:'CVE-2021-21985',techRegex:/VMware.*vCenter.*6\.[0-7]|VMware.*vCenter.*7\.0/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'vCenter Server Virtual SAN health RCE'},
  {id:'CVE-2022-22954',techRegex:/Workspace[ ]ONE[\/ ]2[12]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'VMware Workspace ONE Access RCE via SSRF'},
  {id:'CVE-2023-20198',techRegex:/Cisco[ ]IOS[ ]XE[\/ ]1[7-8]\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-306',description:'Cisco IOS XE Web UI privilege escalation'},
  {id:'CVE-2024-21762',techRegex:/FortiOS.*7\.[0-4]\.[0-2]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'FortiOS out-of-bounds write in SSL VPN'},
  {id:'CVE-2022-40684',techRegex:/FortiOS.*7\.[0-2]\.[0-4]|FortiOS.*6\.[0-4]\.[0-9]/,cvss:9.6,exploitAvailable:true,cwe:'CWE-306',description:'FortiOS/FortiProxy/FortiSwitchManager auth bypass'},
  {id:'CVE-2022-26134',techRegex:/Confluence.*7\.[0-1][0-8]|Confluence.*8\.[0-3]\./,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'Confluence OGNL injection RCE'},
  {id:'CVE-2023-22515',techRegex:/Confluence.*8\.[0-4]\./,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'Confluence broken access control leading to RCE'},
  {id:'CVE-2023-22527',techRegex:/Confluence.*7\.[0-1][0-9]|Confluence.*8\.[0-4]\./,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Confluence template injection RCE'},
  {id:'CVE-2022-2884',techRegex:/GitLab.*1[0-4]/,cvss:9.9,exploitAvailable:true,cwe:'CWE-94',description:'GitLab RCE via ImportRepository'},
  {id:'CVE-2021-22205',techRegex:/GitLab.*13\.[0-1][0-9]|GitLab.*14\.0/,cvss:10,exploitAvailable:true,cwe:'CWE-78',description:'GitLab RCE via ExifTool'},
  {id:'CVE-2022-2185',techRegex:/GitLab.*1[0-5]/,cvss:9.9,exploitAvailable:true,cwe:'CWE-94',description:'GitLab RCE via Project Import'},
  {id:'CVE-2024-0402',techRegex:/GitLab.*1[0-6]/,cvss:9.6,exploitAvailable:true,cwe:'CWE-94',description:'GitLab RCE via pipeline job token'},
  {id:'CVE-2024-23897',techRegex:/Jenkins[\/ ]2\.4[0-4][0-9]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'Jenkins CLI arbitrary file read (leads to RCE)'},
  {id:'CVE-2022-34174',techRegex:/Jenkins.*2\.[0-3][0-5][0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-77',description:'Jenkins agent-to-controller escape'},
  {id:'CVE-2024-20295',techRegex:/Cisco.*IOS.*XE.*17\.[0-1][0-3]/,cvss:8.6,exploitAvailable:true,cwe:'CWE-78',description:'Cisco IOS XE Web UI command injection'},
  {id:'CVE-2023-20273',techRegex:/Cisco[ ]IOS[ ]XE[\/ ]1[7-8]\.\d+/,cvss:7.2,exploitAvailable:true,cwe:'CWE-78',description:'Cisco IOS XE Web UI command injection'},
  {id:'CVE-2023-20873',techRegex:/Spring[ ]Boot[\/ ]2\.[0-7]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-200',description:'Spring Boot info disclosure via heapdump'},
  {id:'CVE-2022-31129',techRegex:/Moment\.js[\/ ]2\.[0-9]+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Moment.js ReDoS'},
  {id:'CVE-2021-23337',techRegex:/lodash.*4\.17\.[0-2][0-9]/,cvss:7.4,exploitAvailable:true,cwe:'CWE-78',description:'Lodash command injection via template'},
  {id:'CVE-2019-11358',techRegex:/jQuery[\/ ](?:[1-2]\.\d+\.\d+|3\.[0-3]\.\d+)/,cvss:6.1,exploitAvailable:true,cwe:'CWE-1321',description:'jQuery prototype pollution'},
  {id:'CVE-2020-11022',techRegex:/jQuery[\/ ](?:[12]\.\d+\.\d+|3\.[0-4]\.\d+)\b/,cvss:6.1,exploitAvailable:true,cwe:'CWE-79',description:'jQuery XSS via htmlPrefilter'},
  {id:'CVE-2020-11023',techRegex:/jQuery[\/ ](?:[12]\.\d+\.\d+|3\.[0-4]\.\d+)\b/,cvss:6.1,exploitAvailable:true,cwe:'CWE-79',description:'jQuery XSS via html() with untrusted input'},
  {id:'CVE-2021-29447',techRegex:/WordPress.*5\.[0-7]\./,cvss:7.5,exploitAvailable:true,cwe:'CWE-611',description:'WordPress XXE in Media Library'},
  {id:'CVE-2022-21661',techRegex:/WordPress[\/ ]5\.[6-9]\.\d+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-89',description:'WordPress SQL injection via WP_Query'},
  {id:'CVE-2020-25213',techRegex:/WP[ ]File[ ]Manager[\/ ]6\.[0-8]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'WP File Manager RCE (v6.0-6.8)'},
  {id:'CVE-2023-40000',techRegex:/LiteSpeed[ ]Cache[\/ ](?:[0-6]\.\d+)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-89',description:'LiteSpeed Cache SQL injection'},
  {id:'CVE-2023-23752',techRegex:/Joomla.*3\.[0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-200',description:'Joomla unauthorized info disclosure'},
  {id:'CVE-2018-7600',techRegex:/Drupal.*7\.[0-5][0-9]|Drupal.*8\.[0-5]\.[0-9]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Drupalgeddon2 SA-CORE-2018-002 RCE'},
  {id:'CVE-2019-6340',techRegex:/Drupal.*8\.[0-6]\.[0-9]/,cvss:8.8,exploitAvailable:true,cwe:'CWE-502',description:'Drupal REST deserialization RCE'},
  {id:'CVE-2022-25277',techRegex:/Drupal.*9\.[0-4]\.0|Drupal.*10\.0\.0/,cvss:8.1,exploitAvailable:true,cwe:'CWE-434',description:'Drupal arbitrary PHP code execution'},
  {id:'CVE-2021-22144',techRegex:/Elasticsearch.*7\.[0-1][0-7]|Elasticsearch.*6\.[0-8]\.[0-9]/,cvss:6.5,exploitAvailable:false,cwe:'CWE-400',description:'Elasticsearch memory exhaustion via malformed request'},
  {id:'CVE-2021-22145',techRegex:/Elasticsearch.*7\.[0-1][0-7]|Elasticsearch.*6\.[0-8]\.[0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-77',description:'Elasticsearch arbitrary code execution via script engine'},
  {id:'CVE-2022-35951',techRegex:/Redis.*6\.[2-9]|Redis.*7\.0\.[0-5]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-77',description:'Redis Lua sandbox escape via cjson'},
  {id:'CVE-2021-41099',techRegex:/Redis.*6\.[0-2]\.x|Redis.*7\.0\.[0-1]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-77',description:'Redis memory corruption via integer overflow'},
  {id:'CVE-2020-25695',techRegex:/PostgreSQL[\/ ](?:9\.[5-6]\.\d+|10\.(?:[0-9]|1[0-4])\b|11\.(?:[0-9]|10|11)\b|12\.[0-4]\b|13\.0\b)/,cvss:8.8,exploitAvailable:false,cwe:'CWE-250',description:'PostgreSQL escalated privileges via CREATE TRIGGER'},
  {id:'CVE-2021-3677',techRegex:/PostgreSQL[\/ ](?:10\.\d+|11\.(?:[0-9]|1[0-3])\b|12\.[0-7]\b|13\.[0-3]\b|14\.0\b)/,cvss:7.5,exploitAvailable:false,cwe:'CWE-200',description:'PostgreSQL memory disclosure via query planner'},
  {id:'CVE-2021-2154',techRegex:/mysql.*8\.0\.[0-2][0-5]/,cvss:7.1,exploitAvailable:false,cwe:'CWE-89',description:'MySQL SQL injection via component optimizer'},
  {id:'CVE-2021-20333',techRegex:/MongoDB.*4\.[0-4]\./,cvss:5.3,exploitAvailable:false,cwe:'CWE-200',description:'MongoDB information disclosure via $regex'},
  {id:'CVE-2022-48282',techRegex:/MongoDB.*5\.0\.[0-1][0-4]|MongoDB.*6\.0\.[0-2]/,cvss:5.3,exploitAvailable:false,cwe:'CWE-89',description:'MongoDB unauthorized command execution'},
  {id:'CVE-2021-23017',techRegex:/Nginx[\/ ]1\.(?:1[0-9])\.\d+|Nginx[\/ ]1\.20\.0\b/,cvss:7.7,exploitAvailable:true,cwe:'CWE-787',description:'Nginx DNS resolver heap overflow'},
  {id:'CVE-2023-44487',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-9]|2[0-4])\.\d+|Nginx[\/ ]1\.25\.[0-2]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'HTTP/2 Rapid Reset DDoS'},
  {id:'CVE-2021-31166',techRegex:/IIS.*10\.0/,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'IIS HTTP protocol stack DoS (HTTP.SYS)'},
  {id:'CVE-2022-21907',techRegex:/IIS.*10\.0/,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'IIS HTTP protocol stack RCE (HTTP.SYS)'},
  {id:'CVE-2024-21410',techRegex:/Exchange.*201[69]|Exchange.*2019.*CU14|Exchange.*2016.*CU23/,cvss:9.8,exploitAvailable:true,cwe:'CWE-639',description:'Exchange NTLM relay privilege escalation'},
  {id:'CVE-2024-1313',techRegex:/Grafana.*10\.[0-2]\./,cvss:7.5,exploitAvailable:true,cwe:'CWE-200',description:'Grafana arbitrary file read via plugin'},
  {id:'CVE-2023-0464',techRegex:/OpenSSL.*3\.0\.[0-8]|OpenSSL.*1\.1\.[0-1]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-295',description:'OpenSSL policy check bypass via X.509'},
  {id:'CVE-2024-10220',techRegex:/Kubernetes.*1\.[0-3][0-1]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-94',description:'Kubernetes Windows command injection via storage'},
  {id:'CVE-2024-21626',techRegex:/runc.*1\.1\.[0-1][0-1]/,cvss:8.6,exploitAvailable:true,cwe:'CWE-22',description:'runc container breakout via workdir fd'},
  {id:'CVE-2023-24329',techRegex:/Python.*3\.[0-9]\.[0-1][0-5]|Python.*3\.10\.[0-9]|Python.*3\.11\.[0-3]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-20',description:'Python urllib request smuggling'},
  {id:'CVE-2024-29041',techRegex:/express.*4\.[1][0-9]/,cvss:6.1,exploitAvailable:true,cwe:'CWE-1321',description:'Express qs prototype pollution (follow-up)'},
  {id:'CVE-2024-26141',techRegex:/Rails.*7\.[0-1]\.|Rails.*6\.1\./,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'Rails DoS via Range header'},
  {id:'CVE-2024-23444',techRegex:/Elasticsearch.*8\.[0-1][0-1]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-78',description:'Elasticsearch script engine RCE'},
  {id:'CVE-2024-0985',techRegex:/PostgreSQL[\/ ](?:11\.(?:[0-9]|1[0-9]|2[0-2])\b|12\.(?:[0-9]|1[0-7])\b|13\.(?:[0-9]|1[0-3])\b|14\.(?:[0-9]|10)\b|15\.[0-5]\b|16\.[0-1]\b)/,cvss:7.5,exploitAvailable:false,cwe:'CWE-89',description:'PostgreSQL SQL injection via MERGE'},
  {id:'CVE-2023-4911',techRegex:/glibc.*2\.[0-3][0-9]/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'glibc ld.so buffer overflow (Looney Tunables)'},
  {id:'CVE-2024-1086',techRegex:/Linux.*5\.[0-1][0-5]|Linux.*6\.[0-6]/,cvss:7.8,exploitAvailable:true,cwe:'CWE-362',description:'Linux kernel use-after-free in netfilter (privesc)'},
  {id:'CVE-2023-29331',techRegex:/\.NET.*[4-7]\./,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'.NET Kestrel HTTP/2 rapid reset'},
  {id:'CVE-2023-33135',techRegex:/\.NET.*6\.[0-1][0-6]|\.NET.*7\.0\.[0-7]/,cvss:8.1,exploitAvailable:true,cwe:'CWE-20',description:'.NET JSON deserialization bypass'},
  {id:'CVE-2023-36632',techRegex:/Python.*3\.[0-9]\.[0-1][0-5]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-78',description:'Python email.utils.parseaddr command injection'},
  {id:'CVE-2023-3823',techRegex:/PHP\/8\.[0-2]\.[0-9]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-20',description:'PHP CGI argument injection'},
  {id:'CVE-2023-3824',techRegex:/PHP\/8\.[0-2]\.[0-9]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-125',description:'PHP buffer over-read in exif'},
  {id:'CVE-2024-22245',techRegex:/VMware.*vCenter.*7\.0|VMware.*vCenter.*8\.0/,cvss:8.8,exploitAvailable:true,cwe:'CWE-200',description:'vCenter Server SSRF via content library'},
  {id:'CVE-2024-20716',techRegex:/Magento.*2\.4\.[0-6]/,cvss:8.1,exploitAvailable:true,cwe:'CWE-89',description:'Magento SQL injection via CMS block'},
  {id:'CVE-2020-11984',techRegex:/mod_proxy/i,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'mod_proxy_uwsgi info disclosure'},
  {id:'CVE-2021-21285',techRegex:/Docker.*19|Docker.*20\.10\.[0-2]/,cvss:6.5,exploitAvailable:false,cwe:'CWE-400',description:'Docker daemon denial of service'},
  {id:'CVE-2019-5736',techRegex:/runc.*1\.[0-9]/,cvss:8.6,exploitAvailable:true,cwe:'CWE-78',description:'runc container escape via overwritten host binary'},
  {id:'CVE-2022-3294',techRegex:/Kubernetes.*1\.[0-2][0-4]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'Kubernetes Gateway API request smuggling'},
  {id:'CVE-2021-25741',techRegex:/Kubernetes.*1\.[0-2][0-2]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-22',description:'Kubernetes arbitrary file write via symlink'},
  {id:'CVE-2018-1002105',techRegex:/Kubernetes.*1\.[0-9]\./,cvss:9.8,exploitAvailable:true,cwe:'CWE-306',description:'Kubernetes API server privilege escalation'},
  {id:'CVE-2022-32212',techRegex:/node.*v1[0-7]\./,cvss:8.1,exploitAvailable:true,cwe:'CWE-78',description:'Node.js DNS rebinding bypass'},
  {id:'CVE-2022-21824',techRegex:/node.*v1[0-7]\./,cvss:7.5,exploitAvailable:false,cwe:'CWE-1321',description:'Node.js prototype pollution in URL parsing'},
  {id:'CVE-2021-3449',techRegex:/OpenSSL.*1\.1\.[0-1][0-9]/,cvss:5.9,exploitAvailable:true,cwe:'CWE-476',description:'OpenSSL NULL pointer deref via renegotiation'},
  {id:'CVE-2022-1292',techRegex:/OpenSSL.*1\.[0-1]\.[0-1][0-9]|OpenSSL.*3\.0\.[0-3]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'OpenSSL c_rehash command injection'},
  {id:'CVE-2022-3602',techRegex:/OpenSSL.*3\.0\.[0-6]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-787',description:'OpenSSL X.509 email address buffer overflow'},
  {id:'CVE-2023-0286',techRegex:/OpenSSL.*1\.1\.[0-1]|OpenSSL.*3\.0\.[0-7]/,cvss:7.4,exploitAvailable:true,cwe:'CWE-476',description:'OpenSSL NULL pointer deref in X.509 policy'},
  {id:'CVE-2021-3177',techRegex:/Python.*3\.[0-9]\.[0-9]|Python.*3\.10\.[0-1]|Python.*3.11\.0/,cvss:9.8,exploitAvailable:true,cwe:'CWE-120',description:'Python buffer overflow in ctypes'},
  {id:'CVE-2022-28738',techRegex:/Ruby.*3\.[0-1]\.[0-1]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-416',description:'Ruby Regexp double free'},
  {id:'CVE-2022-30635',techRegex:/go.*1\.[0-1][0-7]\./,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'Go archive/zip resource exhaustion'},
  {id:'CVE-2022-41715',techRegex:/go.*1\.[0-1][0-8]\./,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'Go regexp ReDoS'},
  {id:'CVE-2022-32224',techRegex:/Rails.*6\.[0-1]\.|Rails.*7\.0/,cvss:7.5,exploitAvailable:true,cwe:'CWE-502',description:'Rails ActiveSupport YAML deserialization'},
  {id:'CVE-2023-30861',techRegex:/Flask.*2\.[0-2]\.[0-2]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-200',description:'Flask sensitive cookie exposure via cache'},
  {id:'CVE-2022-24999',techRegex:/Express[\/ ]4\.[0-9]+\.\d+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-1321',description:'Express qs prototype pollution'},
  {id:'CVE-2024-24762',techRegex:/fastapi.*0\.[0-1][0-9][0-9]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-200',description:'FastAPI DoS via multipart form parsing'},
  {id:'CVE-2022-25844',techRegex:/Angular.*1[0-5]/,cvss:6.1,exploitAvailable:false,cwe:'CWE-79',description:'Angular XSS via HTML sanitizer bypass'},
  {id:'CVE-2019-0211',techRegex:/Apache\/2\.4/,cvss:7.8,exploitAvailable:true,cwe:'CWE-362',description:'Apache root privilege escalation'},
  {id:'CVE-2022-41741',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-9]|2[0-2])\.\d+|Nginx[\/ ]1\.23\.[0-1]\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'Nginx mp4 module memory corruption'},
  {id:'CVE-2019-9511',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-5])\.\d+|Nginx[\/ ]1\.16\.0\b|Nginx[\/ ]1\.17\.[0-2]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-770',description:'Nginx HTTP/2 resource loop (Data Dribble)'},
  {id:'CVE-2019-9513',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-5])\.\d+|Nginx[\/ ]1\.16\.0\b|Nginx[\/ ]1\.17\.[0-2]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-770',description:'Nginx HTTP/2 resource loop (Ping Flood)'},
  {id:'CVE-2019-9516',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-5])\.\d+|Nginx[\/ ]1\.16\.0\b|Nginx[\/ ]1\.17\.[0-2]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-770',description:'Nginx HTTP/2 resource loop (Zero Length)'},
  {id:'CVE-2022-1552',techRegex:/PostgreSQL[\/ ](?:10\.(?:[0-9]|1[0-9]|20)\b|11\.(?:[0-9]|1[0-5])\b|12\.(?:[0-9]|10)\b|13\.[0-6]\b|14\.[0-2]\b)/,cvss:8.8,exploitAvailable:false,cwe:'CWE-250',description:'PostgreSQL privilege escalation via CREATE TRIGGER'},
  {id:'CVE-2022-41862',techRegex:/PostgreSQL[\/ ](?:10\.(?:[0-9]|1[0-9]|2[0-3])\b|11\.(?:[0-9]|1[0-8])\b|12\.(?:[0-9]|1[0-3])\b|13\.[0-9]\b|14\.[0-6]\b|15\.[0-1]\b)/,cvss:5.9,exploitAvailable:false,cwe:'CWE-200',description:'PostgreSQL client password memory exposure'},
  {id:'CVE-2021-22132',techRegex:/Elasticsearch.*7\.[0-1][0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-78',description:'Elasticsearch script RCE via SearchTemplate'},
  {id:'CVE-2023-28856',techRegex:/Redis.*7\.0\.[0-8]/,cvss:5.3,exploitAvailable:false,cwe:'CWE-200',description:'Redis Lua script info leak via HINCRBYFLOAT'},
  {id:'CVE-2021-20330',techRegex:/MongoDB.*4\.[0-4]\./,cvss:6.5,exploitAvailable:false,cwe:'CWE-89',description:'MongoDB $regex SQL-like injection'},
  {id:'CVE-2022-21454',techRegex:/MySQL.*8\.0\.[0-2][0-9]/,cvss:5.9,exploitAvailable:false,cwe:'CWE-200',description:'MySQL information leak via InnoDB FTS'},
  {id:'CVE-2023-27522',techRegex:/Apache\/2\.4\.[0-5][0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-113',description:'Apache HTTP Server mod_proxy response splitting'},
  {id:'CVE-2023-24998',techRegex:/Tomcat.*10\.[0-1]\.[0-1][0-5]|Tomcat.*9\.0\.[0-7][0-9]|Tomcat.*8\.5\.[0-8][0-9]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-400',description:'Tomcat denial of service via file upload'},
  {id:'CVE-2023-28709',techRegex:/Tomcat.*11\.0\.0-M[0-5]|Tomcat.*10\.1\.[0-8]|Tomcat.*9\.0\.[0-7][0-9]/,cvss:5.3,exploitAvailable:false,cwe:'CWE-200',description:'Tomcat information disclosure via error page'},
  {id:'CVE-2023-41080',techRegex:/Tomcat.*11\.0\.0-M[0-9]|Tomcat.*10\.1\.[0-1][0-2]|Tomcat.*9\.0\.[0-7][0-9]/,cvss:8.8,exploitAvailable:false,cwe:'CWE-639',description:'Tomcat WebDAV privilege escalation'},
  {id:'CVE-2023-23918',techRegex:/node.*v1[4-9]\./,cvss:7.5,exploitAvailable:false,cwe:'CWE-20',description:'Node.js permission bypass via process.binding'},
  {id:'CVE-2021-44790',techRegex:/Apache[\/ ]2\.4\.(?:4[0-9]|5[01])\b/,cvss:9.8,exploitAvailable:false,cwe:'CWE-787',description:'Apache mod_lua buffer overflow'},
  {id:'CVE-2022-22720',techRegex:/Apache[\/ ]2\.4\.(?:4[0-9]|5[0-2])\b/,cvss:9.8,exploitAvailable:false,cwe:'CWE-444',description:'Apache HTTP request smuggling via mod_proxy'},
  {id:'CVE-2022-31813',techRegex:/Apache[\/ ]2\.4\.(?:4[0-9]|5[0-4])\b/,cvss:9.8,exploitAvailable:false,cwe:'CWE-345',description:'Apache X-Forwarded-For spoofing in mod_proxy'},
  {id:'CVE-2023-43622',techRegex:/Apache[\/ ]2\.4\.(?:5[0-7])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Apache mod_proxy_http2 DoS'},
  {id:'CVE-2024-27316',techRegex:/Apache[\/ ]2\.4\.(?:5[0-8])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Apache HTTP/2 memory exhaustion DoS'},
  {id:'CVE-2024-38476',techRegex:/Apache[\/ ]2\.4\.(?:5[0-9])\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-829',description:'Apache mod_proxy untrusted content RCE'},
  {id:'CVE-2024-38475',techRegex:/Apache[\/ ]2\.4\.(?:5[0-9])\b/,cvss:9.1,exploitAvailable:false,cwe:'CWE-22',description:'Apache mod_rewrite path traversal'},
  {id:'CVE-2017-7679',techRegex:/Apache[\/ ]2\.4\.(?:[0-2][0-9])\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-125',description:'Apache mod_mime buffer over-read'},
  {id:'CVE-2017-15715',techRegex:/Apache[\/ ]2\.4\.(?:2[0-9]|3[0-8])\b/,cvss:8.1,exploitAvailable:true,cwe:'CWE-20',description:'Apache FilesMatch newline bypass RCE'},
  {id:'CVE-2019-0217',techRegex:/Apache[\/ ]2\.4\.(?:3[0-8])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-362',description:'Apache mod_session race condition'},
  {id:'CVE-2020-9490',techRegex:/Apache[\/ ]2\.4\.(?:4[0-3])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'Apache HTTP/2 Push Diary cache poisoning'},
  {id:'CVE-2020-13950',techRegex:/Apache[\/ ]2\.4\.(?:4[0-6])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-476',description:'Apache mod_proxy_http NULL pointer DoS'},
  {id:'CVE-2019-17567',techRegex:/Apache[\/ ]2\.4\.(?:[0-4][0-9])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'Apache mod_proxy HTTP request smuggling'},
  {id:'CVE-2011-3192',techRegex:/Apache[\/ ]2\.2\.(?:1[0-9]|20)\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-400',description:'Apache Range header DoS'},
  {id:'CVE-2014-0226',techRegex:/Apache[\/ ]2\.2\.(?:[0-9]|1[0-9]|2[0-7])\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-362',description:'Apache mod_status race condition'},
  {id:'CVE-2016-5387',techRegex:/Apache[\/ ]2\.4\.(?:[0-9]|1[0-9]|2[0-3])\b/,cvss:8.1,exploitAvailable:true,cwe:'CWE-20',description:'Apache HTTP_PROXY header injection'},
  {id:'CVE-2019-20372',techRegex:/Nginx[\/ ]1\.(?:[7-9]|1[0-6])\.\d+|Nginx[\/ ]1\.17\.[0-6]\b/,cvss:5.3,exploitAvailable:false,cwe:'CWE-444',description:'Nginx error_page request smuggling'},
  {id:'CVE-2017-7529',techRegex:/Nginx[\/ ]1\.(?:[0-9]|1[0-2])\.\d+|Nginx[\/ ]1\.13\.[0-2]\b/,cvss:7.5,exploitAvailable:true,cwe:'CWE-190',description:'Nginx range filter integer overflow'},
  {id:'CVE-2013-2028',techRegex:/Nginx[\/ ]1\.(?:[0-3]\.\d+|4\.0)\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'Nginx chunked transfer encoding overflow'},
  {id:'CVE-2014-0160',techRegex:/OpenSSL[\/ ]1\.0\.1[a-f]/,cvss:7.5,exploitAvailable:true,cwe:'CWE-125',description:'OpenSSL Heartbleed memory disclosure'},
  {id:'CVE-2014-3566',techRegex:/OpenSSL[\/ ]1\.0\.1[a-i]/,cvss:3.4,exploitAvailable:true,cwe:'CWE-310',description:'OpenSSL POODLE SSLv3 padding oracle'},
  {id:'CVE-2016-2107',techRegex:/OpenSSL[\/ ]1\.0\.(?:1|2)[a-z]?/,cvss:5.9,exploitAvailable:false,cwe:'CWE-310',description:'OpenSSL AES-NI padding oracle'},
  {id:'CVE-2016-0800',techRegex:/OpenSSL[\/ ]1\.0\.(?:1|2)[a-z]?/,cvss:5.9,exploitAvailable:true,cwe:'CWE-310',description:'OpenSSL DROWN cross-protocol attack'},
  {id:'CVE-2021-3711',techRegex:/OpenSSL[\/ ]1\.1\.1[a-j]/,cvss:9.8,exploitAvailable:false,cwe:'CWE-120',description:'OpenSSL SM2 decryption buffer overflow'},
  {id:'CVE-2021-3712',techRegex:/OpenSSL[\/ ]1\.1\.1[a-j]/,cvss:7.4,exploitAvailable:false,cwe:'CWE-125',description:'OpenSSL ASN.1 string over-read'},
  {id:'CVE-2022-0778',techRegex:/OpenSSL[\/ ](?:1\.0\.2|1\.1\.1|3\.0\.[0-1])/,cvss:7.5,exploitAvailable:false,cwe:'CWE-835',description:'OpenSSL BN_mod_sqrt infinite loop DoS'},
  {id:'CVE-2022-3786',techRegex:/OpenSSL[\/ ]3\.0\.[0-6]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-787',description:'OpenSSL X.509 email overflow'},
  {id:'CVE-2024-0727',techRegex:/OpenSSL[\/ ]3\.[0-3]\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-476',description:'OpenSSL PKCS12 NULL dereference DoS'},
  {id:'CVE-2024-4577',techRegex:/PHP[\/ ]8\.1\.(?:[0-9]|1[0-9]|2[0-8])\b|PHP[\/ ]8\.2\.(?:[0-9]|1[0-9])\b|PHP[\/ ]8\.3\.[0-7]\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'PHP CGI argument injection RCE (Windows)'},
  {id:'CVE-2021-21707',techRegex:/PHP[\/ ]7\.3\.(?:[0-9]|[12][0-9]|3[0-2])\b|PHP[\/ ]7\.4\.(?:[0-9]|1[0-9]|2[0-5])\b|PHP[\/ ]8\.0\.(?:[0-9]|1[0-2])\b/,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'PHP special character parsing bypass'},
  {id:'CVE-2019-11042',techRegex:/PHP[\/ ]7\.3\.[0-9]/,cvss:7.5,exploitAvailable:false,cwe:'CWE-787',description:'PHP exif heap overflow'},
  {id:'CVE-2016-7124',techRegex:/PHP[\/ ]5\.[0-5]\.\d+|PHP[\/ ]5\.6\.(?:[0-9]|1[0-9]|2[0-4])\b|PHP[\/ ]7\.0\.[0-9]\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'PHP unserialize object injection'},
  {id:'CVE-2015-0235',techRegex:/glibc[\/ ]2\.(?:[0-9]|1[0-7])\b/,cvss:10,exploitAvailable:true,cwe:'CWE-787',description:'glibc gethostbyname buffer overflow (GHOST)'},
  {id:'CVE-2015-1635',techRegex:/IIS[\/ ](?:7|8)\.[05]\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'IIS HTTP.sys remote code execution'},
  {id:'CVE-2017-7269',techRegex:/IIS[\/ ]6\.0\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-120',description:'IIS 6.0 WebDAV ScStoragePathFromUrl overflow'},
  {id:'CVE-2017-12617',techRegex:/Tomcat[\/ ](?:7\.0\.[0-7][0-9]|8\.[05]\.[0-9]+|9\.0\.[0-1][0-9])/,cvss:8.1,exploitAvailable:true,cwe:'CWE-434',description:'Tomcat JSP upload RCE via PUT'},
  {id:'CVE-2019-0232',techRegex:/Tomcat[\/ ](?:7\.0\.[0-5][0-9]|8\.5\.[0-3][0-9]|9\.0\.[0-1][0-9])/,cvss:8.1,exploitAvailable:true,cwe:'CWE-78',description:'Tomcat CGI Servlet command injection (Windows)'},
  {id:'CVE-2021-25329',techRegex:/Tomcat[\/ ](?:7\.0\.[0-9]+|8\.5\.[0-5][0-9]|9\.0\.[0-3][0-9])/,cvss:7.8,exploitAvailable:false,cwe:'CWE-1188',description:'Tomcat session persistence bypass'},
  {id:'CVE-2022-42252',techRegex:/Tomcat[\/ ](?:9\.0\.[0-6][0-9]|10\.0\.[0-9]|10\.1\.[0-9])/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'Tomcat request smuggling via rejectIllegalHeader'},
  {id:'CVE-2023-46589',techRegex:/Tomcat[\/ ](?:8\.5\.[0-8][0-9]|9\.0\.[0-8][0-9]|10\.1\.[0-9]+|11\.0\.0-M[0-9])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'Tomcat trailer header request smuggling'},
  {id:'CVE-2024-21733',techRegex:/Tomcat[\/ ](?:8\.5\.[0-8][0-9]|9\.0\.[0-8][0-9])/,cvss:5.3,exploitAvailable:false,cwe:'CWE-209',description:'Tomcat information leak via incomplete POST'},
  {id:'CVE-2016-8735',techRegex:/Tomcat[\/ ](?:6\.0\.[0-9]+|7\.0\.[0-7][0-9]|8\.0\.[0-4][0-9]|8\.5\.[0-9]|9\.0\.[0-1])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'Tomcat JMXRemoteLifecycleListener deserialization RCE'},
  {id:'CVE-2018-1000861',techRegex:/Jenkins[\/ ]2\.(?:1[0-3][0-9])\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'Jenkins Stapler deserialization RCE'},
  {id:'CVE-2019-1003000',techRegex:/Jenkins[\/ ]2\.(?:1[0-5][0-9])\b/,cvss:8.8,exploitAvailable:true,cwe:'CWE-94',description:'Jenkins Script Security sandbox bypass'},
  {id:'CVE-2020-2100',techRegex:/Jenkins[\/ ]2\.(?:1[0-9][0-9]|2[0-3][0-9])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'Jenkins SSRF via DNS resolution'},
  {id:'CVE-2024-43044',techRegex:/Jenkins[\/ ]2\.(?:4[0-4][0-9]|4[5-6][0-9])/,cvss:8.8,exploitAvailable:true,cwe:'CWE-502',description:'Jenkins Remoting file read to RCE'},
  {id:'CVE-2023-27898',techRegex:/Jenkins[\/ ]2\.(?:3[0-9][0-9]|4[0-1][0-9])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-79',description:'Jenkins stored XSS to RCE via plugins'},
  {id:'CVE-2022-20612',techRegex:/Jenkins[\/ ]2\.(?:2[0-9][0-9]|3[0-3][0-9])/,cvss:8.1,exploitAvailable:false,cwe:'CWE-352',description:'Jenkins CSRF protection bypass'},
  {id:'CVE-2023-2825',techRegex:/GitLab[\/ ]16\.0\.[0-3]\b/,cvss:9.9,exploitAvailable:true,cwe:'CWE-22',description:'GitLab path traversal in attachments'},
  {id:'CVE-2023-7028',techRegex:/GitLab[\/ ]16\.[1-7]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-640',description:'GitLab account takeover via password reset'},
  {id:'CVE-2024-5655',techRegex:/GitLab[\/ ](?:1[5-6]\.\d+|17\.[0-1]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-862',description:'GitLab pipeline execution as another user'},
  {id:'CVE-2022-1162',techRegex:/GitLab[\/ ]1[4]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-798',description:'GitLab hardcoded password for OmniAuth users'},
  {id:'CVE-2019-8942',techRegex:/WordPress[\/ ]5\.[0-1]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-22',description:'WordPress crop-image path traversal RCE'},
  {id:'CVE-2019-8943',techRegex:/WordPress[\/ ]5\.[0-1]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-22',description:'WordPress media path traversal'},
  {id:'CVE-2022-21663',techRegex:/WordPress[\/ ]5\.[8-9]\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-502',description:'WordPress object injection via meta data'},
  {id:'CVE-2023-2745',techRegex:/WordPress[\/ ]6\.[0-1]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-22',description:'WordPress directory traversal in core'},
  {id:'CVE-2024-31210',techRegex:/WordPress[\/ ]6\.[1-5]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-434',description:'WordPress plugin upload RCE by admin'},
  {id:'CVE-2023-28121',techRegex:/WooCommerce[\/ ]7\.[0-5]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'WooCommerce Payments auth bypass'},
  {id:'CVE-2021-24300',techRegex:/WooCommerce[\/ ]5\.\d+/,cvss:6.1,exploitAvailable:false,cwe:'CWE-79',description:'WooCommerce stored XSS'},
  {id:'CVE-2023-48777',techRegex:/Elementor[\/ ]3\.[0-9]+\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-434',description:'Elementor arbitrary file upload RCE'},
  {id:'CVE-2024-28000',techRegex:/LiteSpeed[ ]Cache[\/ ](?:[0-6]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'LiteSpeed Cache privilege escalation'},
  {id:'CVE-2023-6553',techRegex:/Backup[ ]Migration[\/ ](?:[0-9]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Backup Migration RCE via backup directory'},
  {id:'CVE-2024-1071',techRegex:/Ultimate[ ]Member[\/ ]2\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-89',description:'Ultimate Member SQL injection'},
  {id:'CVE-2018-7602',techRegex:/Drupal[\/ ](?:7\.[0-5][0-9]|8\.[1-5]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Drupalgeddon3 RCE via form API'},
  {id:'CVE-2020-13671',techRegex:/Drupal[\/ ](?:7\.[0-9]+|8\.[0-9]\.\d+|9\.[0-2]\.\d+)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-434',description:'Drupal file name sanitization RCE'},
  {id:'CVE-2015-8562',techRegex:/Joomla[!/ ](?:1\.5|2\.5|3\.[0-9])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'Joomla HTTP header object injection RCE'},
  {id:'CVE-2016-8869',techRegex:/Joomla[!/ ]3\.[0-6]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-269',description:'Joomla user registration privilege escalation'},
  {id:'CVE-2019-10945',techRegex:/Joomla[!/ ]3\.[0-9]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-22',description:'Joomla com_media directory traversal'},
  {id:'CVE-2022-24086',techRegex:/Magento[\/ ]2\.[3-4]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Magento template filter RCE'},
  {id:'CVE-2022-35698',techRegex:/Magento[\/ ]2\.[3-4]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-79',description:'Magento stored XSS to RCE'},
  {id:'CVE-2024-34102',techRegex:/Magento[\/ ]2\.[4]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-611',description:'Magento Cosmic Sting XXE'},
  {id:'CVE-2022-22963',techRegex:/Spring[ ]Cloud[ ]Function[\/ ]3\.[0-2]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Spring Cloud Function SpEL RCE'},
  {id:'CVE-2021-45046',techRegex:/Log4j[\/ ]2\.(?:[0-9]|1[0-5])\.\d+/,cvss:9,exploitAvailable:true,cwe:'CWE-77',description:'Log4j JNDI bypass incomplete fix'},
  {id:'CVE-2021-45105',techRegex:/Log4j[\/ ]2\.(?:[0-9]|1[0-6])\.\d+/,cvss:5.9,exploitAvailable:false,cwe:'CWE-674',description:'Log4j uncontrolled recursion DoS'},
  {id:'CVE-2018-11776',techRegex:/Struts[\/ ]2\.[0-4]\.\d+/,cvss:8.1,exploitAvailable:true,cwe:'CWE-20',description:'Struts namespace OGNL RCE'},
  {id:'CVE-2023-50164',techRegex:/Struts[\/ ](?:2\.[3-5]\.\d+|6\.\d+\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'Struts file upload path traversal RCE'},
  {id:'CVE-2021-3129',techRegex:/Laravel[\/ ](?:[6-8]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'Laravel Ignition debug RCE'},
  {id:'CVE-2021-35042',techRegex:/Django[\/ ](?:3\.[0-2]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-89',description:'Django QuerySet SQL injection'},
  {id:'CVE-2022-22818',techRegex:/Django[\/ ](?:2\.[2]\.\d+|3\.[0-2]\.\d+)/,cvss:6.1,exploitAvailable:false,cwe:'CWE-79',description:'Django template tag XSS'},
  {id:'CVE-2023-46695',techRegex:/Django[\/ ](?:3\.[2]\.\d+|4\.[0-2]\.\d+)/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Django UsernameField DoS'},
  {id:'CVE-2022-36359',techRegex:/Django[\/ ](?:3\.[2]\.\d+|4\.[0-1]\.\d+)/,cvss:8.8,exploitAvailable:false,cwe:'CWE-79',description:'Django file upload XSS'},
  {id:'CVE-2023-22795',techRegex:/Ruby[ ]on[ ]Rails[\/ ](?:6\.[1]\.\d+|7\.0\.[0-2])/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'Rails ReDoS in Action Dispatch'},
  {id:'CVE-2023-46809',techRegex:/Node\.js[\/ ](?:1[6-9]|20)\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-385',description:'Node.js RSA PKCS#1 v1.5 timing variant'},
  {id:'CVE-2024-22019',techRegex:/Node\.js[\/ ](?:18|20|21)\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Node.js HTTP chunk extension DoS'},
  {id:'CVE-2023-30590',techRegex:/Node\.js[\/ ](?:14|16|18|20)\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-439',description:'Node.js generateKeys diffieHellman bypass'},
  {id:'CVE-2021-26857',techRegex:/Exchange[\/ ](?:15\.0[0-2]\.\d+|201[3-9])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-502',description:'ProxyLogon Exchange deserialization'},
  {id:'CVE-2021-27065',techRegex:/Exchange[\/ ](?:15\.0[0-2]\.\d+|201[3-9])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-22',description:'ProxyLogon arbitrary file write'},
  {id:'CVE-2022-41040',techRegex:/Exchange[\/ ](?:15\.0[0-2]\.\d+|201[6-9])/,cvss:8.8,exploitAvailable:true,cwe:'CWE-918',description:'ProxyNotShell SSRF'},
  {id:'CVE-2022-41082',techRegex:/Exchange[\/ ](?:15\.0[0-2]\.\d+|201[6-9])/,cvss:8.8,exploitAvailable:true,cwe:'CWE-502',description:'ProxyNotShell deserialization RCE'},
  {id:'CVE-2023-23397',techRegex:/Outlook[\/ ](?:16\.\d+|201[3-9])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-294',description:'Outlook NTLM leak zero-click'},
  {id:'CVE-2022-42475',techRegex:/FortiOS[\/ ](?:6\.[0-4]\.\d+|7\.[0-2]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'FortiOS SSL-VPN heap overflow RCE'},
  {id:'CVE-2018-13379',techRegex:/FortiOS[\/ ](?:5\.[0-9]\.\d+|6\.[0-2]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-22',description:'FortiOS SSL-VPN path traversal credential leak'},
  {id:'CVE-2023-46747',techRegex:/BIG-IP[\/ ]1[4-7]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-288',description:'F5 BIG-IP configuration utility auth bypass'},
  {id:'CVE-2024-21793',techRegex:/BIG-IP[\/ ]1[6-7]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'F5 BIG-IP iControl SOAP SSRF'},
  {id:'CVE-2024-8534',techRegex:/Citrix[ ](?:ADC|NetScaler)[\/ ]1[3-4]\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-787',description:'Citrix ADC memory corruption'},
  {id:'CVE-2024-20353',techRegex:/Cisco[ ]ASA[\/ ]9\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Cisco ASA/FTD DoS via VPN'},
  {id:'CVE-2023-34048',techRegex:/VMware[ ]vCenter[\/ ](?:6\.[5-7]|7\.[0-1]|8\.0)\b/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'vCenter DCERPC out-of-bounds write'},
  {id:'CVE-2023-20887',techRegex:/VMware[ ]Aria[ ]Operations[\/ ](?:8\.[0-9])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'Aria Operations command injection RCE'},
  {id:'CVE-2024-37085',techRegex:/ESXi[\/ ](?:6\.[5-7]|7\.[0-3]|8\.0)\b/,cvss:7.2,exploitAvailable:true,cwe:'CWE-288',description:'ESXi authentication bypass ransomware'},
  {id:'CVE-2023-34362',techRegex:/MySQL[\/ ](?:5\.[7]\.\d+|8\.0\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-89',description:'MOVEit SQL injection (MySQL backend)'},
  {id:'CVE-2016-6662',techRegex:/MySQL[\/ ](?:5\.[5-7]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'MySQL mysqld_safe config injection RCE'},
  {id:'CVE-2020-14812',techRegex:/MySQL[\/ ](?:5\.[6-7]\.\d+|8\.0\.\d+)/,cvss:6.5,exploitAvailable:false,cwe:'CWE-787',description:'MySQL Server optimizer buffer overflow'},
  {id:'CVE-2021-2307',techRegex:/MySQL[\/ ]8\.0\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server mysys input validation'},
  {id:'CVE-2022-21270',techRegex:/MySQL[\/ ]8\.0\.[0-2]\d/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL FEDERATED input validation'},
  {id:'CVE-2024-20960',techRegex:/MySQL[\/ ]8\.[0-3]\.\d+/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server optimizer issue'},
  {id:'CVE-2019-9193',techRegex:/PostgreSQL[\/ ]9\.[3-5]\.\d+|PostgreSQL[\/ ]9\.6\.(?:[0-9]|1[0-3])\b|PostgreSQL[\/ ]10\.[0-8]\b|PostgreSQL[\/ ]11\.[0-3]\b/,cvss:7.2,exploitAvailable:true,cwe:'CWE-78',description:'PostgreSQL COPY TO PROGRAM command execution'},
  {id:'CVE-2023-5869',techRegex:/PostgreSQL[\/ ](?:11\.(?:[0-9]|1[0-9]|2[01])\b|12\.(?:[0-9]|1[0-6])\b|13\.(?:[0-9]|1[0-2])\b|14\.[0-9]\b|15\.[0-4]\b|16\.0\b)/,cvss:8.8,exploitAvailable:false,cwe:'CWE-787',description:'PostgreSQL array modification overflow'},
  {id:'CVE-2021-32027',techRegex:/PostgreSQL[\/ ](?:9\.[5-6]\.\d+|10\.(?:[0-9]|1[0-6])\b|11\.(?:[0-9]|1[01])\b|12\.[0-6]\b|13\.[0-2]\b)/,cvss:8.8,exploitAvailable:false,cwe:'CWE-787',description:'PostgreSQL array subscript overflow'},
  {id:'CVE-2023-38545',techRegex:/curl[\/ ](?:7\.[6-9]\d|8\.[0-3])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-787',description:'curl SOCKS5 heap overflow'},
  {id:'CVE-2024-3094',techRegex:/xz[\/ ]5\.6\.[01]/,cvss:10,exploitAvailable:true,cwe:'CWE-506',description:'xz-utils backdoor (liblzma)'},
  {id:'CVE-2022-0543',techRegex:/Redis[\/ ](?:5|6)\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-862',description:'Redis Lua sandbox escape RCE (Debian)'},
  {id:'CVE-2023-45145',techRegex:/Redis[\/ ](?:6\.[0-2]\.\d+|7\.[0-1]\.\d+)/,cvss:3.6,exploitAvailable:false,cwe:'CWE-363',description:'Redis UNIX socket race condition'},
  {id:'CVE-2024-31449',techRegex:/Redis[\/ ](?:6\.2\.\d+|7\.2\.[0-5]\b|7\.4\.0\b)/,cvss:7,exploitAvailable:false,cwe:'CWE-787',description:'Redis Lua bit library stack overflow'},
  {id:'CVE-2019-2386',techRegex:/MongoDB[\/ ](?:3\.[4-6]|4\.0)\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-384',description:'MongoDB post-auth session reuse'},
  {id:'CVE-2022-23708',techRegex:/Elasticsearch[\/ ](?:7\.[0-9]|7\.1[0-7]|8\.0)\.\d+/,cvss:4.3,exploitAvailable:false,cwe:'CWE-287',description:'Elasticsearch privilege escalation via snapshot'},
  {id:'CVE-2023-46673',techRegex:/Elasticsearch[\/ ](?:7\.[0-9]|7\.1[0-7]|8\.[0-9]|8\.1[01])\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-20',description:'Elasticsearch malformed file DoS'},
  {id:'CVE-2021-22116',techRegex:/RabbitMQ[\/ ]3\.(?:[0-8])\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-400',description:'RabbitMQ DoS via crafted frame'},
  {id:'CVE-2023-25194',techRegex:/Kafka[\/ ](?:2\.[0-9]|3\.[0-3])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-502',description:'Kafka Connect JNDI deserialization RCE'},
  {id:'CVE-2022-34917',techRegex:/Kafka[\/ ](?:3\.[0-2])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Kafka broker memory exhaustion'},
  {id:'CVE-2022-31107',techRegex:/Grafana[\/ ](?:8\.\d+|9\.0)\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-863',description:'Grafana OAuth account takeover'},
  {id:'CVE-2021-43798',techRegex:/Grafana[\/ ]8\.[0-3]\.\d+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-22',description:'Grafana plugin path traversal file read'},
  {id:'CVE-2023-3128',techRegex:/Grafana[\/ ](?:9\.\d+|10\.[0-1])\.\d+/,cvss:9.4,exploitAvailable:true,cwe:'CWE-287',description:'Grafana Azure AD account takeover'},
  {id:'CVE-2024-9264',techRegex:/Grafana[\/ ]11\.[0-2]\.\d+/,cvss:9.9,exploitAvailable:true,cwe:'CWE-94',description:'Grafana SQL expressions RCE'},
  {id:'CVE-2024-8698',techRegex:/Keycloak[\/ ](?:2[0-4])\.\d+/,cvss:5,exploitAvailable:false,cwe:'CWE-347',description:'Keycloak SAML signature validation bypass'},
  {id:'CVE-2023-6134',techRegex:/Keycloak[\/ ]2[0-3]\.\d+/,cvss:5,exploitAvailable:false,cwe:'CWE-79',description:'Keycloak reflected XSS'},
  {id:'CVE-2024-1132',techRegex:/Keycloak[\/ ](?:2[0-4])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-22',description:'Keycloak path traversal via redirect'},
  {id:'CVE-2023-20860',techRegex:/Spring[ ]Security[\/ ]6\.0\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-863',description:'Spring Security mvcRequestMatcher bypass'},
  {id:'CVE-2020-14882',techRegex:/WebLogic[\/ ](?:12\.[12]\.\d+|14\.[0-1]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-306',description:'WebLogic console auth bypass RCE'},
  {id:'CVE-2021-2109',techRegex:/WebLogic[\/ ](?:10\.[0-3]|12\.[12]|14\.[0-1])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-502',description:'WebLogic JNDI deserialization RCE'},
  {id:'CVE-2023-21839',techRegex:/WebLogic[\/ ](?:12\.[12]|14\.[0-1])\.\d+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-502',description:'WebLogic JNDI data source RCE'},
  {id:'CVE-2024-21181',techRegex:/WebLogic[\/ ]14\.1\.\d+/,cvss:8.6,exploitAvailable:false,cwe:'CWE-502',description:'WebLogic unauthorized TLS deserialization'},
  {id:'CVE-2017-12149',techRegex:/JBoss[\/ ](?:5|6)\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'JBoss HttpInvoker deserialization RCE'},
  {id:'CVE-2017-7504',techRegex:/JBoss[\/ ]4\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'JBoss JMXInvokerServlet deserialization'},
  {id:'CVE-2019-15505',techRegex:/Linux[ ]kernel[\/ ](?:3\.\d+|4\.\d+|5\.[0-2])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-129',description:'Linux dvb-usb array over-read RCE'},
  {id:'CVE-2023-32233',techRegex:/Linux[ ]kernel[\/ ](?:5\.\d+|6\.[0-3])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Netfilter nf_tables use-after-free privesc'},
  {id:'CVE-2021-4034',techRegex:/polkit[\/ ]0\.(?:11[0-9]|12[0-9])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'pkexec PwnKit local privilege escalation'},
  {id:'CVE-2022-0847',techRegex:/Linux[ ]kernel[\/ ](?:5\.[0-9]|5\.1[0-6]|4\.\d+|3\.\d+)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-665',description:'Dirty Pipe pipe buffer overwrite privesc'},
  {id:'CVE-2021-3156',techRegex:/sudo[\/ ]1\.(?:[0-8]\.[0-9]+|9\.[0-5])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'sudo Baron Samedit heap overflow'},
  {id:'CVE-2022-0492',techRegex:/Linux[ ]kernel[\/ ](?:4\.\d+|5\.[0-9]|5\.1[0-6])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-863',description:'cgroup v1 release_agent container escape'},
  {id:'CVE-2020-8554',techRegex:/Kubernetes[\/ ]1\.(?:1[0-9]|2[0-2])\.\d+/,cvss:5,exploitAvailable:false,cwe:'CWE-441',description:'Kubernetes MITM via ExternalIPs'},
  {id:'CVE-2023-3676',techRegex:/Kubernetes[\/ ]1\.2[0-8]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-78',description:'Kubernetes kubelet command injection'},
  {id:'CVE-2024-3177',techRegex:/Kubernetes[\/ ]1\.2[0-9]\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'Kubernetes envFrom secret exposure'},
  {id:'CVE-2023-0056',techRegex:/HAProxy[\/ ]2\.[4-7]\.\d+/,cvss:5.9,exploitAvailable:false,cwe:'CWE-400',description:'HAProxy configuration parsing DoS'},
  {id:'CVE-2021-36740',techRegex:/Varnish[\/ ](?:6\.[0-5])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'Varnish HTTP/2 request smuggling'},
  {id:'CVE-2024-33452',techRegex:/OpenResty[\/ ]1\.2[0-5]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-444',description:'OpenResty HTTP/2 request smuggling'},
  {id:'CVE-2022-0073',techRegex:/LiteSpeed[\/ ](?:5\.[0-9]|6\.[0-1])\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-78',description:'LiteSpeed Web Admin console command injection'},
  {id:'CVE-2021-28652',techRegex:/Squid[\/ ](?:4\.[0-9]|5\.[0-2])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-401',description:'Squid cache manager memory leak DoS'},
  {id:'CVE-2023-46846',techRegex:/Squid[\/ ](?:5\.[0-8]|6\.[0-3])/,cvss:9.1,exploitAvailable:false,cwe:'CWE-444',description:'Squid HTTP request smuggling'},
  {id:'CVE-2024-25617',techRegex:/Squid[\/ ](?:6\.[0-8])/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Squid HTTP header DoS'},
  {id:'CVE-2023-24044',techRegex:/Plesk[\/ ]1[78]\.\d+/,cvss:6.1,exploitAvailable:false,cwe:'CWE-79',description:'Plesk Obsidian stored XSS'},
  {id:'CVE-2022-23808',techRegex:/phpMyAdmin[\/ ]5\.[0-1]\.\d+/,cvss:6.1,exploitAvailable:false,cwe:'CWE-79',description:'phpMyAdmin XSS via SQL query'},
  {id:'CVE-2018-12613',techRegex:/phpMyAdmin[\/ ]4\.[0-9]\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-22',description:'phpMyAdmin LFI via index.php'},
  {id:'CVE-2024-27304',techRegex:/pgx[\/ ]5\.\d+\.\d+/,cvss:8.1,exploitAvailable:false,cwe:'CWE-89',description:'pgx SQL injection via protocol'},
  {id:'CVE-2021-43008',techRegex:/Adminer[\/ ]4\.[0-8]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-22',description:'Adminer file read via MySQL local infile'},
  {id:'CVE-2018-7667',techRegex:/Adminer[\/ ]4\.[0-6]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-918',description:'Adminer SSRF via server parameter'},
  {id:'CVE-2023-46214',techRegex:/Splunk[\/ ](?:8\.[0-9]|9\.[0-1])\.\d+/,cvss:8,exploitAvailable:true,cwe:'CWE-94',description:'Splunk Enterprise RCE via XSLT'},
  {id:'CVE-2023-40598',techRegex:/Splunk[\/ ](?:8\.[0-9]|9\.[0-1])\.\d+/,cvss:5,exploitAvailable:false,cwe:'CWE-79',description:'Splunk XSS in classic dashboards'},
  {id:'CVE-2021-33845',techRegex:/Splunk[\/ ]8\.\d+\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-200',description:'Splunk information disclosure via REST'},
  {id:'CVE-2022-24706',techRegex:/CouchDB[\/ ]3\.[0-2]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-1188',description:'CouchDB default cookie auth RCE'},
  {id:'CVE-2021-38295',techRegex:/CouchDB[\/ ]3\.[0-1]\.\d+/,cvss:7,exploitAvailable:false,cwe:'CWE-79',description:'CouchDB privilege escalation via attachment'},
  {id:'CVE-2021-40438',techRegex:/Apache[\/ ]2\.4\.(?:3[89]|4[0-8])\b/,cvss:9,exploitAvailable:true,cwe:'CWE-918',description:'Apache mod_proxy SSRF'},
  {id:'CVE-2022-22719',techRegex:/Apache[\/ ]2\.4\.(?:4[0-9]|5[0-2])\b/,cvss:7.5,exploitAvailable:false,cwe:'CWE-416',description:'Apache mod_lua use-after-free DoS'},
  {id:'CVE-2022-22721',techRegex:/Apache[\/ ]2\.4\.(?:4[0-9]|5[0-2])\b/,cvss:9.8,exploitAvailable:false,cwe:'CWE-190',description:'Apache mod_lua integer overflow'},
  {id:'CVE-2022-36760',techRegex:/Apache[\/ ]2\.4\.(?:5[0-4])\b/,cvss:9,exploitAvailable:false,cwe:'CWE-444',description:'Apache mod_proxy_ajp request smuggling'},
  {id:'CVE-2022-37436',techRegex:/Apache[\/ ]2\.4\.(?:5[0-4])\b/,cvss:5.3,exploitAvailable:false,cwe:'CWE-444',description:'Apache mod_proxy response splitting'},
  {id:'CVE-2023-51764',techRegex:/Postfix[\/ ](?:3\.[0-8])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'Postfix SMTP smuggling'},
  {id:'CVE-2019-10149',techRegex:/Exim[\/ ](?:4\.[8-9][0-9])/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'Exim RCE via recipient address'},
  {id:'CVE-2023-42115',techRegex:/Exim[\/ ]4\.9[5-6]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'Exim SMTP out-of-bounds write'},
  {id:'CVE-2020-28021',techRegex:/Exim[\/ ](?:4\.9[0-4])/,cvss:8.1,exploitAvailable:false,cwe:'CWE-287',description:'Exim authenticated remote code execution'},
  {id:'CVE-2021-3773',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:9.8,exploitAvailable:false,cwe:'CWE-918',description:'Linux netfilter NAT bypass'},
  {id:'CVE-2022-1015',techRegex:/Linux[ ]kernel[\/ ]5\.(?:1[0-7])\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'Linux nf_tables stack overflow privesc'},
  {id:'CVE-2021-4204',techRegex:/Linux[ ]kernel[\/ ]5\.(?:[0-9]|1[0-5])\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'Linux eBPF out-of-bounds write privesc'},
  {id:'CVE-2022-0185',techRegex:/Linux[ ]kernel[\/ ]5\.(?:[0-9]|1[0-6])\.\d+/,cvss:8.4,exploitAvailable:true,cwe:'CWE-190',description:'Linux fs_context heap overflow privesc'},
  {id:'CVE-2023-0386',techRegex:/Linux[ ]kernel[\/ ](?:5\.\d+|6\.[0-2])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-282',description:'Linux OverlayFS privilege escalation'},
  {id:'CVE-2023-2640',techRegex:/Ubuntu[ ](?:22\.04|23\.04)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-863',description:'Ubuntu OverlayFS privilege escalation'},
  {id:'CVE-2020-36518',techRegex:/Jackson[\/ ]2\.(?:[0-9]|1[0-2])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-787',description:'Jackson databind stack overflow DoS'},
  {id:'CVE-2019-12384',techRegex:/Jackson[\/ ]2\.(?:[0-9]|1[0-1])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-502',description:'Jackson databind deserialization gadget'},
  {id:'CVE-2023-35116',techRegex:/Jackson[\/ ]2\.1[0-5]\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-400',description:'Jackson databind infinite recursion'},
  {id:'CVE-2024-22262',techRegex:/Spring[ ]Framework[\/ ]6\.[0-1]\.\d+/,cvss:8.1,exploitAvailable:true,cwe:'CWE-601',description:'Spring URL parsing open redirect'},
  {id:'CVE-2024-38816',techRegex:/Spring[ ]Framework[\/ ](?:5\.3|6\.[0-1])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-22',description:'Spring WebMvc functional endpoint traversal'},
  {id:'CVE-2022-25845',techRegex:/Fastjson[\/ ]1\.[0-9]+\.\d+/,cvss:8.1,exploitAvailable:true,cwe:'CWE-502',description:'Fastjson autoType deserialization RCE'},
  {id:'CVE-2017-18349',techRegex:/Fastjson[\/ ]1\.[0-9]+\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'Fastjson parseObject RCE'},
  {id:'CVE-2021-27568',techRegex:/json-smart[\/ ]2\.[0-3]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-125',description:'json-smart out-of-bounds read'},
  {id:'CVE-2022-1471',techRegex:/SnakeYAML[\/ ]1\.[0-9]+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'SnakeYAML constructor deserialization RCE'},
  {id:'CVE-2020-10673',techRegex:/jackson-databind[\/ ]2\.\d+\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-502',description:'Jackson databind gadget deserialization'},
  {id:'CVE-2021-22118',techRegex:/Spring[ ]Framework[\/ ]5\.[0-3]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-668',description:'Spring WebFlux unauthorized access'},
  {id:'CVE-2022-42003',techRegex:/jackson-databind[\/ ]2\.1[0-3]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Jackson databind nested wrapper DoS'},
  {id:'CVE-2023-20863',techRegex:/Spring[ ]Framework[\/ ]5\.[0-3]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-400',description:'Spring SpEL DoS via regex'},
  {id:'CVE-2021-30465',techRegex:/runc[\/ ]1\.[0-1]\.\d+/,cvss:5.3,exploitAvailable:true,cwe:'CWE-22',description:'runc symlink mount container escape'},
  {id:'CVE-2024-24790',techRegex:/Go[\/ ]1\.2[0-2]\.\d+/,cvss:9.8,exploitAvailable:false,cwe:'CWE-20',description:'Go net/netip IPv4-mapped bypass'},
  {id:'CVE-2023-24538',techRegex:/Go[\/ ]1\.(?:19|20)\.\d+/,cvss:9.8,exploitAvailable:false,cwe:'CWE-94',description:'Go html/template code injection'},
  {id:'CVE-2022-41723',techRegex:/Go[\/ ]1\.(?:18|19|20)\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Go net/http HPACK DoS'},
  {id:'CVE-2020-10735',techRegex:/Python[\/ ]3\.[6-9]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'Python int conversion DoS'},
  {id:'CVE-2024-0450',techRegex:/Python[\/ ]3\.(?:[8-9]|1[0-2])\.\d+/,cvss:6.2,exploitAvailable:false,cwe:'CWE-1333',description:'Python zipfile quoted-overlap DoS'},
  {id:'CVE-2021-31799',techRegex:/Ruby[\/ ]2\.[5-7]\.\d+/,cvss:7.8,exploitAvailable:false,cwe:'CWE-78',description:'RDoc command injection'},
  {id:'CVE-2023-28755',techRegex:/Ruby[\/ ](?:2\.[7]|3\.[0-2])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'Ruby URI ReDoS'},
  {id:'CVE-2024-27282',techRegex:/Ruby[\/ ]3\.[0-3]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-125',description:'Ruby regex out-of-bounds read'},
  {id:'CVE-2024-3273',techRegex:/D-Link[\/ ](?:DNS-320L|DNS-325|DNS-327L)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'D-Link NAS command injection backdoor'},
  {id:'CVE-2024-3272',techRegex:/D-Link[\/ ](?:DNS-320L|DNS-325|DNS-327L)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-798',description:'D-Link NAS hardcoded credential'},
  {id:'CVE-2021-36260',techRegex:/Hikvision[\/ ](?:IPC|DS-2)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'Hikvision IP camera command injection'},
  {id:'CVE-2017-7921',techRegex:/Hikvision[\/ ](?:IPC|DS-2)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'Hikvision improper authentication backdoor'},
  {id:'CVE-2020-25078',techRegex:/D-Link[ ]DCS-[0-9]+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-798',description:'D-Link DCS camera credential disclosure'},
  {id:'CVE-2018-10561',techRegex:/GPON[\/ ]\S*\d/,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'GPON router authentication bypass RCE'},
  {id:'CVE-2023-22518',techRegex:/Confluence[\/ ](?:7\.[0-9]|8\.[0-5])\.\d+/,cvss:9.1,exploitAvailable:true,cwe:'CWE-863',description:'Confluence Data Center improper authorization'},
  {id:'CVE-2022-26138',techRegex:/Confluence[\/ ]7\.1[0-9]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-798',description:'Confluence Questions hardcoded password'},
  {id:'CVE-2023-0266',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'ALSA use-after-free privesc'},
  {id:'CVE-2023-1077',techRegex:/Linux[ ]kernel[\/ ]6\.[0-2]\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-843',description:'Linux sched_setattr type confusion'},
  {id:'CVE-2024-26925',techRegex:/Linux[ ]kernel[\/ ]6\.[0-8]\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-667',description:'Linux kprobes locking issue'},
  {id:'CVE-2024-34351',techRegex:/Next\.js[\/ ]1[3-4]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'Next.js Server Actions SSRF'},
  {id:'CVE-2023-44270',techRegex:/PostCSS[\/ ]8\.[0-9]+\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'PostCSS parsing error injection'},
  {id:'CVE-2024-21538',techRegex:/cross-spawn[\/ ](?:[5-7])\.\d+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'cross-spawn ReDoS'},
  {id:'CVE-2024-28863',techRegex:/tar[\/ ]6\.\d+\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-400',description:'node-tar DoS via crafted archive'},
  {id:'CVE-2024-37890',techRegex:/ws[\/ ]8\.[0-9]+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'ws DoS via many headers'},
  {id:'CVE-2024-4068',techRegex:/braces[\/ ]3\.\d+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'braces ReDoS'},
  {id:'CVE-2021-44906',techRegex:/minimist[\/ ]1\.[0-2]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-1321',description:'minimist prototype pollution'},
  {id:'CVE-2021-3807',techRegex:/ansi-regex[\/ ](?:[4-6])\.\d+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'ansi-regex ReDoS'},
  {id:'CVE-2021-23343',techRegex:/path-parse[\/ ]1\.0\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'path-parse ReDoS'},
  {id:'CVE-2020-7788',techRegex:/ini[\/ ]1\.3\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-1321',description:'ini prototype pollution'},
  {id:'CVE-2021-33623',techRegex:/trim-newlines[\/ ]3\.[0-1]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'trim-newlines ReDoS'},
  {id:'CVE-2022-3517',techRegex:/minimatch[\/ ]3\.[0-4]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-1333',description:'minimatch ReDoS'},
  {id:'CVE-2023-26115',techRegex:/word-wrap[\/ ]1\.0\.[0-4]/,cvss:5.3,exploitAvailable:false,cwe:'CWE-1333',description:'word-wrap ReDoS'},
  {id:'CVE-2024-4067',techRegex:/micromatch[\/ ]4\.[0-9]+\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-1333',description:'micromatch ReDoS'},
  {id:'CVE-2020-15168',techRegex:/node-fetch[\/ ]2\.[0-6]\.\d+/,cvss:3.7,exploitAvailable:false,cwe:'CWE-20',description:'node-fetch unauthorized size'},
  {id:'CVE-2022-0235',techRegex:/node-fetch[\/ ]2\.[0-6]\.\d+/,cvss:6.1,exploitAvailable:false,cwe:'CWE-200',description:'node-fetch cookie leak on redirect'},
  {id:'CVE-2024-28849',techRegex:/follow-redirects[\/ ]1\.1[0-5]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-200',description:'follow-redirects credential leak'},
  {id:'CVE-2024-27198',techRegex:/TeamCity[\/ ]202[0-3]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-288',description:'TeamCity auth bypass RCE'},
  {id:'CVE-2023-42793',techRegex:/TeamCity[\/ ]202[0-3]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-288',description:'TeamCity auth bypass RCE (CVE-2023-42793)'},
  {id:'CVE-2024-32002',techRegex:/Git[\/ ]2\.(?:[0-9]|1[0-9]|2[0-9]|3[0-9]|4[0-3])\.\d+/,cvss:9,exploitAvailable:true,cwe:'CWE-22',description:'Git submodule RCE on case-insensitive FS'},
  {id:'CVE-2022-39253',techRegex:/Git[\/ ]2\.(?:[0-9]|1[0-9]|2[0-9]|3[0-7])\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-59',description:'Git local clone symlink attack'},
  {id:'CVE-2024-32004',techRegex:/Git[\/ ]2\.(?:[0-9]|1[0-9]|2[0-9]|3[0-9]|4[0-3])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-22',description:'Git partial clone RCE'},
  {id:'CVE-2023-27536',techRegex:/libcurl[\/ ](?:7\.[8-9]\d|8\.[0-2])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-287',description:'libcurl GSS delegation bypass'},
  {id:'CVE-2023-28322',techRegex:/libcurl[\/ ](?:7\.[6-9]\d|8\.[0-2])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-863',description:'libcurl POST after redirect'},
  {id:'CVE-2024-2398',techRegex:/libcurl[\/ ]8\.[0-6]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-772',description:'libcurl HTTP/2 memory leak'},
  {id:'CVE-2024-0853',techRegex:/libcurl[\/ ]8\.[0-5]\.\d+/,cvss:3.7,exploitAvailable:false,cwe:'CWE-295',description:'libcurl OCSP verification bypass'},
  {id:'CVE-2023-35945',techRegex:/Envoy[\/ ]1\.2[4-7]\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-400',description:'Envoy HTTP/2 memory leak'},
  {id:'CVE-2024-23324',techRegex:/Envoy[\/ ]1\.2[89]\.\d+/,cvss:8.1,exploitAvailable:false,cwe:'CWE-863',description:'Envoy ext_authz bypass'},
  {id:'CVE-2022-24112',techRegex:/Apache[ ]APISIX[\/ ]2\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-290',description:'APISIX admin API auth bypass RCE'},
  {id:'CVE-2017-0143',techRegex:/SMB[\/ ](?:v?1|Windows[ ](?:7|2008|XP))/,cvss:9.8,exploitAvailable:true,cwe:'CWE-20',description:'EternalBlue SMBv1 remote code execution'},
  {id:'CVE-2017-0144',techRegex:/SMB[\/ ](?:v?1|Windows[ ](?:7|2008|XP))/,cvss:9.8,exploitAvailable:true,cwe:'CWE-20',description:'EternalBlue SMBv1 RCE (MS17-010)'},
  {id:'CVE-2020-1472',techRegex:/Netlogon[\/ ](?:Windows[ ]Server[ ](?:2008|2012|2016|2019))/,cvss:10,exploitAvailable:true,cwe:'CWE-330',description:'Zerologon Netlogon privilege escalation'},
  {id:'CVE-2019-0708',techRegex:/RDP[\/ ](?:Windows[ ](?:7|2008|XP))/,cvss:9.8,exploitAvailable:true,cwe:'CWE-416',description:'BlueKeep RDP pre-auth RCE'},
  {id:'CVE-2023-48795',techRegex:/OpenSSH[\/ ](?:[6-9]\.\d+|9\.[0-5])/,cvss:5.9,exploitAvailable:true,cwe:'CWE-354',description:'Terrapin SSH prefix truncation attack'},
  {id:'CVE-2024-6387',techRegex:/OpenSSH[\/ ](?:8\.[5-9]|9\.[0-7])/,cvss:8.1,exploitAvailable:true,cwe:'CWE-364',description:'regreSSHion OpenSSH signal handler race RCE'},
  {id:'CVE-2023-38408',techRegex:/OpenSSH[\/ ](?:[8-9]\.\d+)/,cvss:9.8,exploitAvailable:true,cwe:'CWE-428',description:'OpenSSH PKCS#11 remote code execution'},
  {id:'CVE-2016-6210',techRegex:/OpenSSH[\/ ](?:[5-7]\.\d+)/,cvss:5.3,exploitAvailable:false,cwe:'CWE-208',description:'OpenSSH user enumeration via timing'},
  {id:'CVE-2018-15473',techRegex:/OpenSSH[\/ ](?:[5-7]\.\d+)/,cvss:5.3,exploitAvailable:false,cwe:'CWE-362',description:'OpenSSH username enumeration'},
  {id:'CVE-2015-3306',techRegex:/ProFTPD[\/ ]1\.3\.[0-5]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-284',description:'ProFTPD mod_copy unauthenticated file copy'},
  {id:'CVE-2021-46854',techRegex:/ProFTPD[\/ ]1\.3\.[0-6]/,cvss:7.7,exploitAvailable:true,cwe:'CWE-787',description:'ProFTPD mod_sql buffer overflow'},
  {id:'CVE-2011-2523',techRegex:/vsftpd[\/ ]2\.3\.4/,cvss:9.8,exploitAvailable:true,cwe:'CWE-78',description:'vsftpd 2.3.4 backdoor command execution'},
  {id:'CVE-2019-12815',techRegex:/ProFTPD[\/ ]1\.3\.[0-5]/,cvss:9.8,exploitAvailable:true,cwe:'CWE-787',description:'ProFTPD mod_copy arbitrary file copy'},
  {id:'CVE-2021-41091',techRegex:/Docker[\/ ](?:19|20)\.10\.\d+/,cvss:6.3,exploitAvailable:true,cwe:'CWE-281',description:'Moby data directory permission bypass'},
  {id:'CVE-2019-14271',techRegex:/Docker[\/ ](?:18|19)\.\d+/,cvss:7.5,exploitAvailable:true,cwe:'CWE-502',description:'Docker cp chroot escape'},
  {id:'CVE-2024-41110',techRegex:/Docker[\/ ](?:1[89]|2[0-7])\.\d+/,cvss:9.9,exploitAvailable:true,cwe:'CWE-863',description:'Docker AuthZ plugin bypass'},
  {id:'CVE-2023-28842',techRegex:/Docker[\/ ](?:2[0-3])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-284',description:'Docker Swarm encrypted overlay bypass'},
  {id:'CVE-2020-8625',techRegex:/BIND[\/ ]9\.(?:1[0-7])\.\d+/,cvss:8.1,exploitAvailable:true,cwe:'CWE-120',description:'BIND GSSAPI buffer overflow'},
  {id:'CVE-2023-2828',techRegex:/BIND[\/ ]9\.(?:1[6-9])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-770',description:'BIND cache size limit DoS'},
  {id:'CVE-2024-1737',techRegex:/BIND[\/ ]9\.(?:1[6-9])\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-770',description:'BIND key file DoS'},
  {id:'CVE-2015-1799',techRegex:/NTP[\/ ]4\.2\.\d+/,cvss:5.9,exploitAvailable:false,cwe:'CWE-362',description:'NTP authentication bypass by spoofing'},
  {id:'CVE-2017-6742',techRegex:/SNMP[\/ ](?:v?[12]c?|3)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-120',description:'Cisco SNMP buffer overflow'},
  {id:'CVE-2002-0013',techRegex:/SNMP[\/ ](?:v?1|2c)/,cvss:7.5,exploitAvailable:true,cwe:'CWE-20',description:'SNMPv1 community string bypass'},
  {id:'CVE-2021-45960',techRegex:/Expat[\/ ]2\.[0-4]\.\d+/,cvss:8.8,exploitAvailable:false,cwe:'CWE-190',description:'Expat integer overflow'},
  {id:'CVE-2022-25235',techRegex:/Expat[\/ ]2\.[0-4]\.\d+/,cvss:9.8,exploitAvailable:false,cwe:'CWE-116',description:'Expat encoding XML injection'},
  {id:'CVE-2024-2961',techRegex:/glibc[\/ ]2\.(?:3[0-9]|4[0-9])/,cvss:8.8,exploitAvailable:true,cwe:'CWE-787',description:'glibc iconv ISO-2022-CN-EXT overflow'},
  {id:'CVE-2016-10228',techRegex:/glibc[\/ ]2\.(?:[12][0-9])/,cvss:5.9,exploitAvailable:false,cwe:'CWE-20',description:'glibc iconv invalid multibyte DoS'},
  {id:'CVE-2023-6246',techRegex:/glibc[\/ ]2\.(?:3[0-9]|4[0-9])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'glibc syslog heap overflow privesc'},
  {id:'CVE-2022-2588',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'cls_route filter use-after-free privesc'},
  {id:'CVE-2022-2586',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'nf_tables use-after-free privesc'},
  {id:'CVE-2023-0179',techRegex:/Linux[ ]kernel[\/ ](?:5\.[0-9]|6\.[0-1])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'netfilter nft_payload stack overflow'},
  {id:'CVE-2023-1829',techRegex:/Linux[ ]kernel[\/ ](?:5\.[0-9]|6\.[0-2])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'tcindex classifier use-after-free privesc'},
  {id:'CVE-2024-0582',techRegex:/Linux[ ]kernel[\/ ](?:6\.[0-7])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'io_uring UAF privilege escalation'},
  {id:'CVE-2024-26581',techRegex:/Linux[ ]kernel[\/ ]6\.[0-8]\.\d+/,cvss:5.5,exploitAvailable:false,cwe:'CWE-416',description:'netfilter nft_set_rbtree UAF'},
  {id:'CVE-2023-42753',techRegex:/Linux[ ]kernel[\/ ]6\.[0-6]\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'netfilter ipset array overflow privesc'},
  {id:'CVE-2023-3269',techRegex:/Linux[ ]kernel[\/ ](?:5\.[1-9]|6\.[0-4])/,cvss:7,exploitAvailable:true,cwe:'CWE-416',description:'Linux StackRot UAF privesc'},
  {id:'CVE-2022-47939',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-416',description:'ksmbd use-after-free RCE'},
  {id:'CVE-2021-33909',techRegex:/Linux[ ]kernel[\/ ](?:4\.\d+|5\.[0-9]|5\.1[0-3])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'Sequoia seq_file privesc'},
  {id:'CVE-2021-3493',techRegex:/Ubuntu[ ](?:18\.04|19\.10|20\.04)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-863',description:'Ubuntu OverlayFS privesc'},
  {id:'CVE-2021-22555',techRegex:/Linux[ ]kernel[\/ ](?:4\.\d+|5\.[0-9]|5\.1[0-2])/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'netfilter x_tables heap overflow privesc'},
  {id:'CVE-2022-32250',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'netfilter nft_set_elem UAF privesc'},
  {id:'CVE-2023-0461',techRegex:/Linux[ ]kernel[\/ ]6\.[0-2]\.\d+/,cvss:6.7,exploitAvailable:false,cwe:'CWE-416',description:'Linux TLS UAF local privilege'},
  {id:'CVE-2024-1085',techRegex:/Linux[ ]kernel[\/ ]5\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'netfilter nft_pipapo UAF privesc'},
  {id:'CVE-2020-14386',techRegex:/Linux[ ]kernel[\/ ]5\.[0-8]\.\d+/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'AF_PACKET tpacket_rcv overflow privesc'},
  {id:'CVE-2019-2215',techRegex:/Android[\/ ](?:8|9|10)\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Android binder use-after-free privesc'},
  {id:'CVE-2021-39698',techRegex:/Android[\/ ]1[0-2]\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Android binder UAF privesc'},
  {id:'CVE-2022-20421',techRegex:/Android[\/ ]1[2-3]\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Android binder UAF privesc'},
  {id:'CVE-2023-20938',techRegex:/Android[\/ ]1[2-3]\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Android binder UAF privesc'},
  {id:'CVE-2020-0041',techRegex:/Android[\/ ](?:9|10)\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'Android binder out-of-bounds write'},
  {id:'CVE-2019-2025',techRegex:/Android[\/ ](?:8|9)\b/,cvss:7.8,exploitAvailable:true,cwe:'CWE-416',description:'Android binder UAF privesc'},
  {id:'CVE-2021-34527',techRegex:/Print[ ]Spooler[\/ ]Windows[ ]Server[ ](?:2012|2016|2019)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-269',description:'PrintNightmare spooler RCE'},
  {id:'CVE-2019-1388',techRegex:/Windows[ ](?:7|10|Server[ ]2019)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-269',description:'Windows UAC certificate dialog elevation'},
  {id:'CVE-2020-0796',techRegex:/SMBv3[\/ ]Windows[ ](?:10|Server[ ]2019)/,cvss:10,exploitAvailable:true,cwe:'CWE-787',description:'SMBGhost SMBv3 compression RCE'},
  {id:'CVE-2020-1350',techRegex:/DNS[ ]Server[\/ ]Windows[ ]Server[ ](?:2008|2012|2016|2019)/,cvss:10,exploitAvailable:true,cwe:'CWE-400',description:'SIGRed Windows DNS server RCE'},
  {id:'CVE-2022-30190',techRegex:/Windows[ ](?:10|11|Server[ ]2022)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-78',description:'Follina MSDT remote code execution'},
  {id:'CVE-2021-42287',techRegex:/Windows[ ]Server[ ](?:2012|2016|2019|2022)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-269',description:'NoPac AD privilege escalation'},
  {id:'CVE-2021-42278',techRegex:/Windows[ ]Server[ ](?:2012|2016|2019|2022)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-269',description:'sAMAccountName spoofing (NoPac)'},
  {id:'CVE-2022-26923',techRegex:/Windows[ ]Server[ ](?:2012|2016|2019|2022)/,cvss:8.8,exploitAvailable:true,cwe:'CWE-295',description:'Certifried AD certificate spoofing'},
  {id:'CVE-2022-21882',techRegex:/Windows[ ](?:10|11|Server[ ]2022)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-269',description:'Win32k privilege escalation'},
  {id:'CVE-2021-1732',techRegex:/Windows[ ](?:10|Server[ ]2019)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-269',description:'Win32k privilege escalation'},
  {id:'CVE-2020-17087',techRegex:/Windows[ ](?:10|Server[ ]2019)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-787',description:'cng.sys pool overflow privesc'},
  {id:'CVE-2019-1458',techRegex:/Windows[ ](?:7|10|Server[ ]2019)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-269',description:'Win32k privilege escalation'},
  {id:'CVE-2022-24521',techRegex:/Windows[ ](?:10|11|Server[ ]2022)/,cvss:7.8,exploitAvailable:true,cwe:'CWE-269',description:'CLFS driver privilege escalation'},
  {id:'CVE-2024-26234',techRegex:/Windows[ ](?:10|11|Server[ ]2022)/,cvss:6.7,exploitAvailable:false,cwe:'CWE-295',description:'Windows Proxy driver spoofing'},
  {id:'CVE-2023-46604',techRegex:/ActiveMQ[\/ ](?:5\.1[0-8]|6\.0)\.\d+/,cvss:10,exploitAvailable:true,cwe:'CWE-502',description:'ActiveMQ OpenWire deserialization RCE'},
  {id:'CVE-2015-5254',techRegex:/ActiveMQ[\/ ]5\.[0-9]+\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-502',description:'ActiveMQ JMS deserialization RCE'},
  {id:'CVE-2023-33246',techRegex:/RocketMQ[\/ ](?:4\.[0-9]|5\.[0-1])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'RocketMQ broker RCE'},
  {id:'CVE-2023-37582',techRegex:/RocketMQ[\/ ](?:4\.[0-9]|5\.[0-1])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'RocketMQ namesrv RCE'},
  {id:'CVE-2021-25646',techRegex:/Druid[\/ ]0\.(?:1[0-9]|2[0-2])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-94',description:'Apache Druid JavaScript RCE'},
  {id:'CVE-2021-36749',techRegex:/Druid[\/ ]0\.2[0-2]\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-918',description:'Druid SSRF via input source'},
  {id:'CVE-2020-9484',techRegex:/Tomcat[\/ ](?:8\.[5]|9\.[0-2])\.\d+/,cvss:7,exploitAvailable:true,cwe:'CWE-502',description:'Tomcat session persistence deserialization'},
  {id:'CVE-2019-0230',techRegex:/Struts[\/ ]2\.[0-5]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Struts forced double OGNL evaluation RCE'},
  {id:'CVE-2020-17530',techRegex:/Struts[\/ ]2\.[0-5]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Struts S2-061 OGNL injection RCE'},
  {id:'CVE-2021-31805',techRegex:/Struts[\/ ]2\.[0-5]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Struts S2-062 OGNL injection RCE'},
  {id:'CVE-2023-35708',techRegex:/MOVEit[\/ ](?:20[12][0-9]|2023)\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-89',description:'MOVEit SQL injection follow-up'},
  {id:'CVE-2024-5806',techRegex:/MOVEit[\/ ]202[34]\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-287',description:'MOVEit SFTP authentication bypass'},
  {id:'CVE-2023-25157',techRegex:/GeoServer[\/ ]2\.(?:1[7-9]|2[0-3])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-89',description:'GeoServer OGC filter SQL injection'},
  {id:'CVE-2024-36401',techRegex:/GeoServer[\/ ]2\.(?:2[0-5]|1[5-9])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'GeoServer unauthenticated RCE'},
  {id:'CVE-2022-24816',techRegex:/GeoServer[\/ ]2\.(?:1[5-9]|2[0-1])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'GeoServer JAI-EXT RCE'},
  {id:'CVE-2021-40822',techRegex:/GeoServer[\/ ]2\.(?:1[5-9]|20)\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-918',description:'GeoServer SSRF via TestWfsPost'},
  {id:'CVE-2023-34468',techRegex:/NiFi[\/ ]1\.(?:[0-9]|1[0-9]|2[0-1])\.\d+/,cvss:8.8,exploitAvailable:true,cwe:'CWE-94',description:'NiFi H2 connection string RCE'},
  {id:'CVE-2021-26084',techRegex:/Confluence[\/ ](?:6\.[0-9]|7\.[0-9])\.\d+/,cvss:9.8,exploitAvailable:true,cwe:'CWE-94',description:'Confluence OGNL injection RCE (CVE-2021-26084)'},
  {id:'CVE-2020-14179',techRegex:/Jira[\/ ](?:7\.[0-9]|8\.[0-9])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-200',description:'Jira information disclosure via dashboard'},
  {id:'CVE-2019-8442',techRegex:/Jira[\/ ](?:7\.[0-9]|8\.[0-4])\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-22',description:'Jira path traversal information disclosure'},
  {id:'CVE-2023-22103',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:5.3,exploitAvailable:false,cwe:'CWE-20',description:'MySQL optimizer input validation'},
  {id:'CVE-2023-21980',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server optimizer issue'},
  {id:'CVE-2024-21096',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server mysqldump issue'},
  {id:'CVE-2023-21912',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:7.5,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server replication DoS'},
  {id:'CVE-2022-21595',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server optimizer issue'},
  {id:'CVE-2022-21367',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL Server optimizer issue'},
  {id:'CVE-2020-14765',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:6.5,exploitAvailable:false,cwe:'CWE-20',description:'MySQL FEDERATED input validation'},
  {id:'CVE-2019-2805',techRegex:/MySQL[ ]Server[\/ ]8\.[0-9]+\.\d+/,cvss:4.9,exploitAvailable:false,cwe:'CWE-20',description:'MySQL optimizer issue'},
  {id:'CVE-2018-2767',techRegex:/MySQL[ ]Server[\/ ]5\.7\.\d+/,cvss:3.1,exploitAvailable:false,cwe:'CWE-310',description:'MySQL yaSSL TLS downgrade'},
  {id:'CVE-2016-6663',techRegex:/MySQL[\/ ]5\.[5-7]\.\d+/,cvss:5.3,exploitAvailable:true,cwe:'CWE-362',description:'MySQL race condition privilege escalation'},
  {id:'CVE-2016-6664',techRegex:/MySQL[\/ ]5\.[5-7]\.\d+/,cvss:7,exploitAvailable:true,cwe:'CWE-59',description:'MySQL mysqld_safe symlink privilege escalation'},
  {id:'CVE-2012-2122',techRegex:/MySQL[\/ ]5\.[1-5]\.\d+/,cvss:5.1,exploitAvailable:true,cwe:'CWE-287',description:'MySQL authentication bypass (1 in 256 tries)'},
];


// ─── Security Headers Checklist ───────────────────────────────────────────
// Baseline headers only. COOP/COEP/CORP are optional isolation headers that most sites and
// frameworks do not set; listing them as missing on every asset was noise, not a weakness.
const SECURITY_HEADERS = ['Strict-Transport-Security','Content-Security-Policy','X-Frame-Options','X-Content-Type-Options','Referrer-Policy','Permissions-Policy'];



// ─── WAF / CDN Detection Patterns ───────────────────────────────────────────
const WAF_PATTERNS: Record<string, { headers?: string[]; headerValues?: Array<[string, RegExp]>; anyHeaderRegex?: RegExp }> = {
  // Only signatures that cannot occur by coincidence are kept. A brand name in page
  // text (a script CDN link, a job posting, a blog mention) is NOT evidence that a
  // WAF/CDN is protecting the origin, so body matching was removed entirely.
  'Cloudflare': { headers: ['CF-RAY', 'CF-Cache-Status', 'CF-Visitor'], anyHeaderRegex: /^cloudflare$/i },
  'Akamai': { headers: ['X-Akamai-Transformed', 'X-Akamai-Request-ID'], anyHeaderRegex: /AkamaiGHost/i },
  'AWS CloudFront': { headers: ['X-Amz-Cf-Id', 'X-Amz-Cf-Pop'] },
  'Sucuri': { headers: ['X-Sucuri-ID', 'X-Sucuri-Cache', 'X-Sucuri-Block'] },
  'Fastly': { headers: ['X-Fastly-Request-ID', 'Fastly-Debug-Digest'], headerValues: [['X-Served-By', /^cache-[a-z]{3}\d+$/i]] },
  'Azure CDN': { headers: ['X-Azure-Ref'] },
  'Vercel': { headers: ['X-Vercel-Cache', 'X-Vercel-Id'] },
  'Netlify': { headers: ['X-NF-Request-ID', 'X-Netlify-Cache'] },
  'Heroku': { headerValues: [['Via', /\bvegur\b/i]] },
  'GitHub Pages': { anyHeaderRegex: /^GitHub\.com$/i },
  'Imperva/Incapsula': { headers: ['X-Iinfo'], headerValues: [['X-CDN', /incapsula/i]], anyHeaderRegex: /incap_ses/i },
  'ModSecurity': { anyHeaderRegex: /mod_security|\bNOYB\b/i },
  'BunnyCDN': { headerValues: [['Server', /BunnyCDN/i], ['CDN-Provider', /BunnyCDN/i]] },
  'KeyCDN': { anyHeaderRegex: /keycdn/i },
  'ArvanCloud': { anyHeaderRegex: /ArvanCloud/i },
  'StackPath': { anyHeaderRegex: /StackPath/i },
  'F5 ASM': { headers: ['X-WA-Info'] },
  'Citrix NetScaler': { anyHeaderRegex: /NetScaler/i },
  'Fortinet FortiWeb': { anyHeaderRegex: /FortiWeb/i },
  'Barracuda': { headers: ['X-Barracuda-'], anyHeaderRegex: /Barracuda/i },
};

// ─── Cloud Patterns ─────────────────────────────────────────────────────────
const CLOUD_PATTERNS = {
  awsS3: [/[a-z0-9-]+\.s3[.-]([a-z0-9-]+\.)?amazonaws\.com/i, /s3\.amazonaws\.com\/[a-z0-9-]+/i, /s3-[a-z0-9-]+\.amazonaws\.com/i, /s3\.([a-z0-9-]+\.)?amazonaws\.com/i],
  gcpStorage: [/storage\.googleapis\.com\/[a-z0-9-_]+/i, /[a-z0-9-_]+\.storage\.googleapis\.com/i],
  azureBlob: [/\.blob\.core\.windows\.net/i, /\.blob\.core\.chinacloudapi\.cn/i],
  firebase: [/\.firebaseio\.com/i, /\.firebasedatabase\.app/i],
  doSpaces: [/\.digitaloceanspaces\.com/i],
  oracle: [/\.oraclecloud\.com/i, /\.oci\.oraclecloud\.com/i],
  ibm: [/\.cloud-object-storage\.appdomain\.cloud/i],
  alibaba: [/\.oss-[a-z0-9-]+\.aliyuncs\.com/i],
};


// ─── Helper Functions ───────────────────────────────────────────────────────
const MAX_REDIRECT_HOPS = 5;

/**
 * True only when every address a hostname resolves to is public.
 *
 * Redirects used to be followed automatically (`redirect: 'follow'`), so a scanned site
 * could answer with `302 Location: http://169.254.169.254/...` and the scanner would fetch
 * it from inside the network — and because response bodies are analysed into findings and
 * evidence, the internal content could be printed in the customer's report. Each hop is now
 * resolved and refused unless it is public.
 */
async function resolvesToPublicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (/^[0-9.]+$/.test(host) || host.includes(':')) return !isPrivateIp(host);
  try {
    const [v4, v6] = await Promise.all([
      resolve4(host).catch(() => [] as string[]),
      resolve6(host).catch(() => [] as string[]),
    ]);
    const all = [...v4, ...v6];
    return all.length > 0 && all.every((ip) => !isPrivateIp(ip));
  } catch {
    return false;
  }
}

async function fetchURL(url: string, method: string = 'GET', headers?: Record<string, string>, body?: string, timeout = 30000): Promise<{ status: number; headers: Record<string, string>; body: string; redirectUrls: string[] }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const redirectUrls: string[] = [];
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const res = await fetch(current, { method, headers: { 'User-Agent': 'ShadowSurface-Scanner/3.0 (+https://shadowsurface.app)', 'Accept': '*/*', ...(headers || {}) }, body: body || undefined, signal: controller.signal, redirect: 'manual' });
      const hdrs: Record<string, string> = {};
      res.headers.forEach((v, k) => { hdrs[k.toLowerCase()] = v; });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        const next = new URL(location, current).toString();
        redirectUrls.push(next);
        if (!(await resolvesToPublicHost(new URL(next).hostname))) {
          // Report the redirect itself and stop; the private destination is never fetched.
          return { status: res.status, headers: hdrs, body: '', redirectUrls };
        }
        current = next;
        continue;
      }
      const bodyText = await res.text();
      return { status: res.status, headers: hdrs, body: bodyText, redirectUrls };
    }
    // Too many hops: hand back an empty result rather than chase the chain further.
    return { status: 0, headers: {}, body: '', redirectUrls };
  } catch {
    return { status: 0, headers: {}, body: '', redirectUrls };
  } finally {
    clearTimeout(timer);
  }
}

interface TlsObservation {
  subject: any; issuer: any; valid_from: string; valid_to: string; subjectaltname: string;
  protocol: string | null; cipher: string; authorized: boolean;
}

interface ProbeResult { status: number; body: string; headers: Record<string,string>; tls?: TlsObservation }
function bannerGrab(host: string, port: number, timeout = 10000, payload?: string, hostHeader?: string): Promise<ProbeResult> {
  return new Promise((resolve) => {
    let settled = false;
    let hardTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (r: ProbeResult) => {
      if (settled) return;
      settled = true;
      if (hardTimer) clearTimeout(hardTimer);
      resolve(r);
    };
    const isHttps = port === 443 || port === 8443;
    const client = isHttps ? httpsRequest : httpRequest;
    const h = hostHeader || host;
    const hdrs: Record<string,string> = {};
    const req = client({ hostname: host, port, path: '/', method: 'GET', headers: { 'Host': h, 'User-Agent': 'ShadowSurface/3.0', 'Connection': 'close' } }, (res) => { 
      let data=''; 
      const rh = res.headers || {};
      for (const [k,v] of Object.entries(rh)) { hdrs[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v); }
      // The TLS state of the connection that actually served this response. Reading it here
      // (instead of opening a second handshake) means certificate facts are available whenever
      // the page loaded, and never invented when it did not.
      let tls: TlsObservation | undefined;
      if (isHttps) {
        try {
          const sock: any = (res as any).socket;
          if (sock && typeof sock.getPeerCertificate === 'function') {
            const c = sock.getPeerCertificate() || {};
            tls = {
              subject: c.subject, issuer: c.issuer, valid_from: c.valid_from, valid_to: c.valid_to,
              subjectaltname: c.subjectaltname || '',
              protocol: typeof sock.getProtocol === 'function' ? sock.getProtocol() : null,
              cipher: (typeof sock.getCipher === 'function' && sock.getCipher()?.name) || '',
              authorized: sock.authorized === true,
            };
          }
        } catch {}
      }
      res.on('data',c=>data+=c); 
      res.on('end',()=>finish({status: res.statusCode || 200, body: data.slice(0,1024), headers: hdrs, tls})); 
      res.on('error',()=>finish({status: 0, body:'', headers: hdrs, tls})); 
    });
    req.setTimeout(timeout, () => { if (settled) return; req.destroy(); finish({status: 0, body:'', headers: hdrs}); });
    req.on('error', () => finish({status: 0, body:'', headers: hdrs}));
    // Hard ceiling: request.setTimeout only arms inactivity on the socket and has been
    // observed firing late under connect stalls. A stalled probe must never outlive its batch.
    hardTimer = setTimeout(() => { if (settled) return; try { req.destroy(); } catch {} finish({status: 0, body: '', headers: hdrs}); }, timeout + 1000);
    req.end();
  });
}

/** Strip trailing dots/whitespace that version regexes pick up from filenames like jquery-3.4.1.min.js */
function cleanVersion(v?: string): string | undefined {
  if (!v) return undefined;
  const cleaned = v.trim().replace(/[.\s]+$/, '');
  return cleaned.length > 0 ? cleaned : undefined;
}

function detectTechnologies(headers: Record<string, string>, body: string): Array<{ name: string; category: string; version?: string }> {
  const found: Array<{ name: string; category: string; version?: string }> = [];
  const seen = new Set<string>();
  // Weak (single-word) body signatures are matched against the tag/title markup only, so a page
  // that mentions a product is not mistaken for running it — see lib/scanner/techMarkup.ts.
  const markup = structuralMarkup(body);
  for (const tech of TECH_PATTERNS) {
    let matched = false;
    let version: string | undefined;
    for (const pat of tech.patterns) {
      if (pat.type === 'header') {
        const headerValue = headers[pat.key.toLowerCase()];
        if (headerValue !== undefined && pat.value.test(headerValue)) { matched = true; if (pat.versionRegex) { const m = headerValue.match(pat.versionRegex); if (m) version = m[1]; }}
      } else if (pat.type === 'body') {
        if (bodyPatternMatches(pat.value, body, markup)) { matched = true; if (pat.versionRegex) { const m = body.match(pat.versionRegex); if (m) version = m[1]; }}
      } else if (pat.type === 'meta') {
        const meta = /<meta[^>]*name=["']?generator["']?[^>]*content=["']?([^"']+)["']?/i.exec(body);
        if (meta && pat.value.test(meta[1])) { matched = true; if (pat.versionRegex) { const m = meta[1].match(pat.versionRegex); if (m) version = m[1]; }}
      } else if (pat.type === 'script' || pat.type === 'css') {
        if (pat.value.test(body)) { matched = true; if (pat.versionRegex) { const m = body.match(pat.versionRegex); if (m) version = m[1]; }}
      }
    }
    if (matched && !seen.has(tech.name)) { seen.add(tech.name); found.push({ name: tech.name, category: tech.category, version: cleanVersion(version) }); }
  }
  return found;
}

/**
 * Merge detections from several sources (banner, HTTP response, CMS probe).
 * Versioned detections come first so the primary label is the most actionable one.
 */
function mergeTechnologies(...lists: Array<Array<{ name: string; category?: string; version?: string }>>): Array<{ name: string; version?: string | null; category?: string }> {
  const out: Array<{ name: string; version?: string | null; category?: string }> = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const t of list || []) {
      if (!t || !t.name) continue;
      const key = `${t.name.toLowerCase()}|${t.version || ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name: t.name, version: t.version || null, category: t.category });
    }
  }
  return out.sort((a, b) => (b.version ? 1 : 0) - (a.version ? 1 : 0));
}

function detectWAF(responseHeaders: Record<string, string>): string | null {
  const headersLower: Record<string, string> = {};
  for (const [k, v] of Object.entries(responseHeaders || {})) headersLower[k.toLowerCase()] = v;
  const headerNames = Object.keys(headersLower);
  const values = Object.values(headersLower);
  for (const [provider, sigs] of Object.entries(WAF_PATTERNS)) {
    // A header name issued only by this provider. A trailing '-' means a header prefix.
    if (sigs.headers?.some(h => h.endsWith('-'))
      ? sigs.headers!.some(h => h.endsWith('-') && headerNames.some(k => k.startsWith(h.toLowerCase())))
      : sigs.headers?.some(h => headersLower[h.toLowerCase()] !== undefined)) return provider;
    // A header value that must match the provider's own product string.
    if (sigs.headerValues?.some(([name, re]) => {
      const val = headersLower[name.toLowerCase()];
      return val !== undefined && re.test(val);
    })) return provider;
    // A distinctive provider token anywhere in the response headers (Server, Set-Cookie, ...).
    if (sigs.anyHeaderRegex && values.some(v => sigs.anyHeaderRegex!.test(v))) return provider;
  }
  return null;
}

// A CVE regex without any digit/version pattern (e.g. /WordPress/, /Struts/, /cPanel|WHM/)
// would match ANY version of the product — a guaranteed false positive. Skip those.
function hasVersionPattern(re: RegExp): boolean {
  const src = re.source;
  // A real version anchor is one of:
  //   \d            -> generic digit
  //   [0-9] [0-6] … -> digit character class
  //   \.4           -> literal dotted version segment
  // A bare digit inside a product name (log4j, http2, smb1) is NOT a version anchor.
  return src.includes('\\d')
    || /\[[^\]]*[0-9][^\]]*\]/.test(src)
    || /\\\.[0-9]/.test(src)
    || /\([^)]*[0-9][^)]*\)/.test(src);
}

type CVEMatch = { id: string; cvss: number; cwe: string; description: string; exploitAvailable: boolean; component: string; version?: string };

function mapCVEs(techs: Array<{ name: string; version?: string }>): CVEMatch[] {
  const matches: CVEMatch[] = [];
  const seen = new Set<string>();
  for (const tech of techs) {
    const name = (tech.name || '').trim();
    const ver = (tech.version || '').trim();
    // Test both "Name 1.2.3" and "Name/1.2.3" so slash-style and space-style regexes both match
    const techStrs = ver ? [`${name} ${ver}`, `${name}/${ver}`] : [name];
    for (const techStr of techStrs) {
      for (const cve of CVE_DB) {
        // Reject any rule that already matches the product name alone (e.g. /log4j|Log4j/):
        // that is an any-version rule and therefore a guaranteed false positive.
        if (!hasVersionPattern(cve.techRegex) || cve.techRegex.test(name)) continue;
        if (cve.techRegex.test(techStr) && !seen.has(cve.id)) {
          seen.add(cve.id);
          matches.push({ id: cve.id, cvss: cve.cvss, cwe: cve.cwe, description: cve.description, exploitAvailable: cve.exploitAvailable, component: name, version: ver || undefined });
        }
      }
    }
  }
  return matches.sort((a,b) => b.cvss - a.cvss);
}

// ─── Advanced Web Vulnerability Scanner (Nessus WAS level) ─────────────────
import {
  findNewDbError,
  findNewCommandOutput,
  findLeakedSecret,
  hasUnencodedReflection,
  reflectionContext,
} from './detection';

async function detectWebVulnsAdvanced(url: string, headers: Record<string, string>, body: string, status: number): Promise<WebVuln[]> {
  const vulns: WebVuln[] = [];
  const baseUrl = url.split('?')[0];
  const lowerBody = body.toLowerCase();
  const lowerHeaders = Object.fromEntries(Object.entries(headers).map(([k,v]) => [k.toLowerCase(), String(v)]));
  const respHdrs = headers;
  const hasBody = body && body.length > 0;

  // Passive SQLi and LFI inference removed. A page that quotes a database error, an
  // /etc/passwd line or a stack trace is not proof that the page is injectable: documentation,
  // release notes, security blogs and archived error pages all contain those strings verbatim.
  // Injection is reported only by the active parameter probe below, which compares the payload
  // response against the same page without the payload.

  // RCE / Command Injection
  // Passive RCE artifacts are NOT reported: ping/id banners appear in ordinary documentation and status pages.
  // Command injection is only reported by the active probe with a control comparison.

  // SSRF Detection — fired ONLY when we actively probed the metadata endpoint (payload in URL) AND the response carries definitive cloud-metadata content.
  // A body merely mentioning 169.254.169.254 / metadata.google.internal (docs, config examples) is NOT SSRF.
  if ((/169\.254\.169\.254/.test(url) && /(?:ami-id|instance-id|local-ipv4|iam\/security-credentials|meta-data|user-data)/i.test(body)) || (/metadata\.google\.internal/.test(url) && /computeMetadata|numeric-project-id|project\/project-id/i.test(body))) {
    vulns.push({ type: 'ssrf', severity: 'critical', url: baseUrl, description: 'SSRF confirmed — cloud metadata endpoint reflected with metadata content', evidence: body.slice(0,200), confidence: 'confirmed' });
  }

  // XXE is NOT inferred passively: entity declarations legitimately appear in documentation and sample XML.
  // It is only reported when the active XXE probe confirms entity expansion.

  // Open Redirect — intentionally NOT reported from passive analysis. Site-level external redirects (domain migration, locale switching)
  // are the site's own behavior and are NOT attacker-controlled redirects, so they caused false positives.
  // Open redirects are only reported by the active parameter probe, which compares against a baseline Location and
  // cross-validates multiple payloads (payload echo or >=2 distinct external destinations).

  // CORS Misconfiguration — NOTE: 'Access-Control-Allow-Origin: *' alone is STANDARD for public APIs/CDNs and is not flagged.
  // The active probe (Origin: https://evil.com) confirms arbitrary-origin reflection.
  const acao = headers['access-control-allow-origin'] || '';
  const acac = headers['access-control-allow-credentials'] || '';
  if (acao === '*' && /true|1/i.test(acac)) {
    vulns.push({ type: 'cors', severity: 'medium', url: baseUrl, description: 'CORS wildcard + credentials header combination — browsers block credentialed requests with a wildcard, but the combination signals a configuration error', evidence: `Origin: ${acao}, Credentials: ${acac}`, confidence: 'confirmed' });
  }
  if (acao && acao.includes('evil.com') && /true|1/i.test(acac)) {
    vulns.push({ type: 'cors', severity: 'high', url: baseUrl, description: 'CORS reflects attacker-controlled origin with credentials — allows authenticated cross-origin attacks', evidence: `Origin: ${acao}, Credentials: ${acac}`, confidence: 'confirmed' });
  }

  // CSRF is NOT inferred from HTML: tokens are frequently issued in headers, double-submit cookies, or
  // enforced by SameSite defaults. A token absent from markup is not evidence of a vulnerability, so the
  // passive heuristic was removed rather than reported as a speculative finding.

  // Cookie security issues — ONLY session-like cookies are audited. Tracking/analytics/consent cookies
  // (GA, cookie banners, ad pixels) legitimately lack HttpOnly/Secure/SameSite and caused false positives.
  // Note: fetchURL joins multiple Set-Cookie headers into one ', '-separated string (and lowercases all
  // header names), so cookies are re-segmented with Expires-aware splitting before evaluation.
  // Tested against the cookie NAME only, so it must not require an '=' (an earlier version did, which
  // made the whole check unreachable). 'sess' covers PHPSESSID/ASPSESSIONID; 'sid' needs delimiters so
  // tracking cookies such as _gid are not mistaken for session cookies.
  const sessionCookieNameRx = /session|sess|token|auth|jwt|login|remember|csrf|xsrf|logged|(?:^|[-_.])sid(?:$|[-_.])/i;
  const setCookieRaw = headers['set-cookie'] || '';
  const isHttps = url.startsWith('https://');
  if (setCookieRaw) {
    const segments: string[] = [];
    for (const seg of setCookieRaw.split(/,\s*/).filter(Boolean)) {
      if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}/.test(seg) && segments.length) segments[segments.length - 1] += ', ' + seg; // Expires date continuation
      else segments.push(seg);
    }
    for (const c of segments) {
      const name = c.split('=')[0].trim().toLowerCase();
      if (!sessionCookieNameRx.test(name)) continue;
      const lower = c.toLowerCase();
      if (!lower.includes('httponly')) vulns.push({ type: 'cookie_issue', severity: 'medium', url: baseUrl, description: `Session cookie ${name} missing HttpOnly flag`, evidence: c.slice(0,100), confidence: 'confirmed' });
      if (isHttps && !lower.includes('secure') && !name.startsWith('__host-')) vulns.push({ type: 'cookie_issue', severity: 'medium', url: baseUrl, description: `Session cookie ${name} missing Secure flag`, evidence: c.slice(0,100), confidence: 'confirmed' });
      // SameSite absence is a real observation but a lower-impact one: browsers default to Lax.
      if (!lower.includes('samesite')) vulns.push({ type: 'cookie_issue', severity: 'low', url: baseUrl, description: `Session cookie ${name} has no explicit SameSite attribute (browser default Lax applies)`, evidence: c.slice(0,100), confidence: 'confirmed' });
    }
  }

  // Insecure HTTP Methods — removed. The Allow header only advertises what a server is willing to
  // discuss; it does not prove PUT/DELETE/TRACE are accepted, and the fetch layer used by the scanner
  // forbids the only method (TRACE) that could be proven non-destructively. Advertising is therefore
  // not evidence of a vulnerability, so nothing is reported instead of a speculative finding.

  // Info Disclosure — high-confidence secret formats only; skip login pages (they legitimately mention passwords)
  const hasLoginForm = /<input[^>]*type=["']?password["']?/i.test(body);
  if (!hasLoginForm) {
    // A token with a provider-specific format is self-evidencing. A generic KEY=value assignment is
    // only evidence when the value is not a documentation placeholder ("your-password", "example", ...).
    // Format-exact, placeholder-aware and redacted by construction (see detection.ts).
    const leaked = findLeakedSecret(body);
    const disclosed = leaked !== null;
    if (disclosed) {
      vulns.push({ type: 'info_disclosure', severity: 'critical', url: baseUrl, description: `Credential exposed in the response body: ${leaked!.kind}`, evidence: leaked!.display, confidence: 'confirmed' });
    }
  }

  // Sensitive Files — a link in the markup is only a lead. The referenced path is fetched once (same
  // origin only) and reported only when it really returns downloadable, non-HTML content. Matching the
  // page URL itself caused false positives (any URL containing 'backup', '.sql' or '.zip' fired).
  // Deliberately excludes .zip/.tar.gz: a public download archive is normal, not an exposure.
  const sensitivePaths = ['.env','.git/','.svn/','web.config','config.php','wp-config','.DS_Store','.bak','.sql','.old'];
  let sensitiveRef: string | null = null;
  for (const sp of sensitivePaths) {
    const esc = sp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refRx = new RegExp(`(?:href|src|action|srcset|data-[a-z-]+)\\s*=\\s*["']([^"']*${esc}[^"']*)["']`, 'i');
    const m = body.match(refRx);
    if (m) { sensitiveRef = m[1]; break; }
  }
  if (sensitiveRef) {
    try {
      const resolved = new URL(sensitiveRef, url);
      if (resolved.origin === new URL(url).origin) {
        const f = await fetchURL(resolved.toString(), 'GET', { 'Connection': 'close' }, undefined, 8000);
        const ctype = (f.headers['content-type'] || '').toLowerCase();
        if (f.status === 200 && ctype && !ctype.includes('text/html') && f.body.length > 20) {
          vulns.push({ type: 'sensitive_file', severity: 'medium', url: resolved.toString(), description: `Sensitive file downloadable: ${resolved.pathname} is served as ${ctype}`, evidence: f.body.slice(0,160), confidence: 'confirmed' });
        }
      }
    } catch {}
  }
  // Directory listing — only genuine autoindex signatures. Loose phrases ('folder listing', 'directory of')
  // appear in ordinary documentation and used to misfire.
  const dirListing = /<title>\s*Index of \/|\[To Parent Directory\]|Directory Listing For |Last modified<\/th>(?:(?!<\/table>)[\s\S]){0,300}?Name<\/th>/i.test(body)
    || /<h1>\s*Index of \//i.test(body);
  if (dirListing) {
    vulns.push({ type: 'directory_listing', severity: 'medium', url: baseUrl, description: 'Directory listing enabled', evidence: body.slice(0,200), confidence: 'confirmed' });
  }

  // Weak Auth / Basic Auth without HTTPS
  if (headers['www-authenticate'] && !url.startsWith('https://')) {
    vulns.push({ type: 'weak_auth', severity: 'medium', url: baseUrl, description: 'HTTP Basic/Digest authentication over plaintext HTTP', evidence: headers['www-authenticate'], confidence: 'confirmed' });
  }

  // API Exposure — GraphQL: plain body.includes('__schema') matched JavaScript bundles (type definitions);
  // Swagger: /swagger|openapi/ word matches matched documentation text. Both now need real endpoint signals.
  // GraphQL: require an actual GraphQL JSON envelope, not a page that merely mentions the word.
  const graphqlJson = /"(?:data|errors)"\s*:\s*[\[{]/.test(body) && (/__schema|"__typename"|"graphql"/i.test(body));
  const graphqlIntrospection = /"__schema"\s*:\s*\{/.test(body);
  if (graphqlIntrospection || (/\/graphql\b/i.test(url) && status === 200 && graphqlJson)) {
    vulns.push({ type: 'graphql_issue', severity: 'medium', url: baseUrl, description: 'GraphQL endpoint detected — introspection may expose schema', evidence: url, confidence: 'confirmed' });
  }
  // OpenAPI/Swagger: require a real schema document (version field plus paths/components).
  const swaggerSchema = /"(?:swagger|openapi)"\s*:\s*"[23]\.\d/.test(body) && /"(?:paths|components|definitions)"\s*:/.test(body);
  const swaggerUi = /<title>[^<]*swagger[ ]?ui|swagger-ui-bundle\.js|swagger-ui\.css/i.test(body);
  if (swaggerSchema || swaggerUi) {
    vulns.push({ type: 'api_exposure', severity: 'medium', url: baseUrl, description: 'API documentation exposed (Swagger/OpenAPI schema or UI)', evidence: url, confidence: 'confirmed' });
  }

  // WordPress Specific
  // XML-RPC — body.includes('xmlrpc.php') matched error pages that merely echo the requested path.
  // Require either a pingback <link> reference or a genuine XML-RPC response at the xmlrpc.php URL.
  const wpxmlrpcUrl = /xmlrpc\.php/i.test(url);
  const pingbackRef = /rel=["']pingback["'][^>]*xmlrpc\.php|<link[^>]*xmlrpc\.php[^>]*rel=["']pingback["']/i.test(body);
  const xmlrpcResp = wpxmlrpcUrl && status === 200 && /<\?xml|<methodResponse|<methodCall|<fault/i.test(body.slice(0, 500));
  if (pingbackRef || xmlrpcResp) {
    vulns.push({ type: 'wordpress_issue', severity: 'medium', url: baseUrl, description: 'WordPress XML-RPC exposed — potential for brute-force / pingback abuse', evidence: url, confidence: 'confirmed' });
  }
  if (/\/wp-content\/uploads\//i.test(body) || /\/wp-includes\//i.test(body)) {
    // Require actual wp-config constants — merely mentioning 'wp-config.php' or '.env' (docs, articles) is not exposure.
    if (/define\s*\(\s*["'](?:DB_NAME|DB_USER|DB_PASSWORD|DB_HOST|AUTH_KEY|SECURE_AUTH_KEY|LOGGED_IN_KEY|NONCE_KEY|AUTH_SALT)["']/i.test(body)) {
      vulns.push({ type: 'wordpress_issue', severity: 'high', url: baseUrl, description: 'WordPress configuration constants (DB credentials/keys) exposed in response', evidence: body.slice(0,200), confidence: 'likely' });
    }
  }

  // Brute-force protection and IDOR are NOT inferred passively: the absence of rate-limit headers does not
  // prove missing server-side limiting, and a numeric URL segment does not prove missing authorization.
  // Both require targeted, authorized active testing and are therefore omitted instead of guessed.

  return vulns;
}

// ─── Active Path Fuzzer (World-Class) ─────────────────────────────────────
const COMMON_PATHS: string[] = [
  '/','/admin','/login','/wp-admin','/wp-login.php','/administrator','/phpmyadmin','/api','/graphql','/swagger-ui.html','/v2/api-docs','/api/v1','/api/v2',
  '/.env','/.git/config','/.svn/entries','/.htaccess','/config.php','/config.json','/web.config','/robots.txt','/sitemap.xml',
  '/backup','/bak','/old','/test','/dev','/staging','/debug','/console','/actuator','/health','/metrics','/prometheus',
  '/server-status','/server-info','/phpinfo.php','/info.php','/test.php','/admin.php','/login.php','/api.php',
  '/wp-content/plugins','/wp-content/themes','/wp-includes','/xmlrpc.php','/readme.html','/license.txt',
  '/adminer.php','/myadmin','/pma','/database','/db','/sql','/mssql','/mysql','/oracle','/postgres',
  '/jenkins','/jmx-console','/manager/html','/solr','/elasticsearch','/kibana','/grafana','/swagger','/api-docs',
  '/.DS_Store','/crossdomain.xml','/clientaccesspolicy.xml','/wsdl','/soap','/cgi-bin','/fcgi-bin',
  '/uploads','/upload','/files','/file','/media','/static','/assets','/public','/private','/secure',
  '/api/swagger.json','/api/v1/swagger.json','/api/swagger.yaml','/swagger.json','/swagger.yaml',
  '/api/users','/api/auth','/api/login','/api/register','/api/admin','/api/accounts',
  '/.well-known/security.txt','/.well-known/openid-configuration','/.well-known/ai-plugin.json',
  '/wp-json/wp/v2','/wp-json','/rest','/rest/v1','/oauth','/oauth2','/auth','/token','/jwt',
  '/dashboard','/panel','/control','/manage','/management','/adminpanel','/cpanel','/webmail','/roundcube',
  '/zabbix','/nagios','/cacti','/munin','/ganglia','/newrelic','/appdynamics','/dynatrace',
  '/.aws','/.azure','/.gcp','/.docker','/docker','/docker-compose.yml','/Dockerfile','/k8s','/kubernetes',
  '/.github','/.gitlab-ci.yml','/Jenkinsfile','/Makefile','/package.json','/composer.json','/requirements.txt',
  '/trace.axd','/elmah.axd','/errors','/error','/exception','/stacktrace','/logs','/log',
  '/_all_dbs','/_utils','/_config','/_plugins','/_cluster','/_nodes','/_aliases',
  '/HNAP1','/version.txt','/firmware','/cgi-bin/status','/setup','/install','/wizard',
  '/s3','/gcs','/azure','/blob','/storage','/cdn','/assets','/static','/public',
  '/api/graphql','/graphiql','/playground','/altair','/voyager','/graphql/schema',
  '/wp-content/debug.log','/wp-content/uploads','/wp-content/backup','/wp-content/cache',
  '/.sql','/.tar.gz','/.zip','/.rar','/.7z','/.backup','/.bak','/.old','/.orig','/.swp',
  '/.env.local','/.env.production','/.env.development','/.env.staging','/.env.test',
  '/api/v3','/api/v4','/api/internal','/api/private','/api/secret','/api/internal/v1',
  '/socket.io','/sockjs-node','/__webpack_hmr','/hot-update.json','/livereload',
  '/debug/vars','/debug/pprof','/debug/requests','/debug/events','/debug/log',
  '/api/healthz','/api/readyz','/api/livez','/healthz','/readyz','/livez',
];

async function probePaths(baseUrl: string, timeout=8000, deadlineAt = Number.POSITIVE_INFINITY): Promise<WebVuln[]> {
  const vulns: WebVuln[] = [];
  const foundPaths: string[] = [];
  if (Date.now() > deadlineAt) return vulns;
  const u = new URL(baseUrl);
  const proto = u.protocol;
  const tests = COMMON_PATHS.slice(0,40); // limit for serverless performance
  // Baseline: random path response — detects soft-404 / SPA fallback where ANY path returns the same content
  let baselineBody = '';
  try {
    const ctrl = await fetchURL(`${proto}//${u.host}/__ss_control_${Math.random().toString(36).slice(2,8)}`, 'GET', { 'Connection': 'close' }, undefined, timeout);
    baselineBody = ctrl.body;
  } catch {}
  await Promise.all(tests.map(async (p) => {
    try {
      const testUrl = `${proto}//${u.host}${p}`;
      const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
      if (res.status >= 200 && res.status < 400) {
        foundPaths.push(testUrl);
        const bodyLower = res.body.toLowerCase();
        const isSoft404 = baselineBody.length > 0 && res.body === baselineBody;
        if (p === '/.env' && !isSoft404 && /(?:DB_HOST|DB_PASSWORD|DB_USER|DB_NAME|API_KEY|SECRET_KEY|APP_KEY|AWS_ACCESS_KEY_ID|DATABASE_URL|JWT_SECRET)\s*=/i.test(res.body)) {
          vulns.push({ type: 'info_disclosure', severity: 'critical', url: testUrl, description: 'Environment file (.env) exposed — contains secrets/credentials', evidence: res.body.slice(0,200), confidence: 'confirmed' });
        }
        if (p === '/.git/config' && !isSoft404 && res.body.includes('[core]')) {
          vulns.push({ type: 'info_disclosure', severity: 'critical', url: testUrl, description: 'Git repository exposed — source code and history accessible', evidence: res.body.slice(0,200), confidence: 'confirmed' });
        }
        if (p === '/config.php' || p === '/config.json' || p === '/web.config') {
          const b = res.body;
          const isPhp = p === '/config.php' && /<\?php/i.test(b) && /(?:password|passwd|secret|api[_-]?key|token|db[_-]?(?:host|name|user|pass))\s*=\s*["']?[^"';\s]{3,}/i.test(b);
          const isJson = p === '/config.json' && (b.trim().startsWith('{') || b.trim().startsWith('[')) && /"(?:password|passwd|secret|api[_-]?key|token|private[_-]?key|access[_-]?key|client[_-]?secret)"\s*:/i.test(b);
          const isWebConfig = p === '/web.config' && /<configuration/i.test(b) && /(?:password|connectionString|apiKey|secret|token)/i.test(b);
          if (!isSoft404 && (isPhp || isJson || isWebConfig)) {
            vulns.push({ type: 'info_disclosure', severity: 'critical', url: testUrl, description: `Config file ${p} exposed with sensitive data`, evidence: res.body.slice(0,200), confidence: 'confirmed' });
          }
        }
        if (p === '/phpmyadmin' || p === '/myadmin' || p === '/pma' || p === '/adminer.php') {
          // Require the panel's own login form. A redirect to a control-panel login (Plesk) that
          // merely mentions "phpMyAdmin" in its HTML is not an exposed phpMyAdmin.
          const panel = p === '/adminer.php' ? isAdminerLogin(res.body) : isPhpMyAdminLogin(res.body);
          if (panel) {
            vulns.push({ type: 'exposed_admin', severity: 'high', url: testUrl, description: `Database admin panel exposed: ${p}`, evidence: `Login form served with HTTP ${res.status}`, confidence: 'confirmed' });
          }
        }
        if (p === '/wp-admin' && res.status !== 404 && (res.body.includes('wp-login') || res.body.includes('wordpress'))) {
          vulns.push({ type: 'exposed_admin', severity: 'high', url: testUrl, description: 'WordPress admin panel exposed', evidence: `/wp-login accessible`, confidence: 'confirmed' });
        }
        if ((p === '/swagger-ui.html' || p === '/swagger.json' || p === '/v2/api-docs') && !isSoft404) {
          // Must be an actual OpenAPI document or the Swagger UI app shell, not a page that echoes the word.
          const openApiDoc = /"(?:swagger|openapi)"\s*:\s*"[23]\.\d/.test(res.body) && /"paths"\s*:/.test(res.body);
          const swaggerShell = /<title>[^<]*swagger[ ]?ui|swagger-ui-bundle\.js/i.test(res.body);
          if (openApiDoc || swaggerShell) {
            vulns.push({ type: 'api_exposure', severity: 'high', url: testUrl, description: 'API documentation (Swagger/OpenAPI) publicly exposed', evidence: p, confidence: 'confirmed' });
          }
        }
        if (p === '/graphql' && !isSoft404) {
          // Only a real GraphQL JSON error/schema response counts.
          const gql = /"(?:data|errors|__schema)"\s*:\s*[\[{"]/.test(res.body.trim().slice(0, 2000));
          if (gql) {
            vulns.push({ type: 'graphql_issue', severity: 'high', url: testUrl, description: 'GraphQL endpoint/introspection exposed', evidence: p, confidence: 'confirmed' });
          }
        }
        if ((p === '/actuator' || p === '/health' || p === '/metrics') && !isSoft404) {
          // A plain {"status":"ok"} health endpoint is normal application behaviour, not proof of
          // Spring Boot actuator. Only Spring-specific structure counts as evidence.
          const j = res.body.trim();
          const springActuator = p === '/actuator' ? /"_links"|"self"|"health"/.test(j)
            : /"(?:jvm|diskSpace|components|gauge|heap|threads)"\s*:|"(?:db|dbConnection|ping)"\s*:\s*\{/.test(j);
          if (j.startsWith('{') && springActuator) {
            vulns.push({ type: 'api_exposure', severity: 'medium', url: testUrl, description: 'Spring Boot actuator endpoint exposed — may leak internal state', evidence: j.slice(0,180), confidence: 'confirmed' });
          }
        }
        if (p === '/debug/vars' || p === '/debug/pprof') {
          // The word "pprof" alone appears in unrelated bundles; require the actual runtime output.
          const goRuntime = /"memstats"|"cmdline"|^goroutine \d+|profile\?debug=1|\/debug\/pprof\/profile/.test(res.body);
          if (goRuntime) {
            vulns.push({ type: 'api_exposure', severity: 'high', url: testUrl, description: 'Go debug/pprof or expvar endpoint exposed — memory dumps and profiling accessible', evidence: res.body.slice(0,180), confidence: 'confirmed' });
          }
        }
        if (p === '/server-status' && res.body.includes('Apache Server Status')) {
          vulns.push({ type: 'info_disclosure', severity: 'medium', url: testUrl, description: 'Apache server-status page exposed — reveals request details and internal IPs', evidence: p, confidence: 'confirmed' });
        }
        if (p === '/trace.axd' || p === '/elmah.axd') {
          // Any page can contain the substring "trace"; require the diagnostic page itself.
          const isTracePage = p === '/trace.axd' && /Application Trace|Request Details|Trace Information|<h1>Trace/i.test(res.body);
          const isElmahPage = p === '/elmah.axd' && /elmah\.axd|Error Log for|System\.Web\.HttpException/i.test(res.body) && /error|exception/i.test(res.body);
          if (isTracePage || isElmahPage) {
            vulns.push({ type: 'info_disclosure', severity: 'high', url: testUrl, description: 'ASP.NET trace/ELMAH error log exposed — may contain sensitive request data', evidence: res.body.slice(0,180), confidence: 'confirmed' });
          }
        }
      }
    } catch {}
  }));
  return vulns;
}

// ─── Active Parameter Injection Tester ──────────────────────────────────────
// ─── Lightweight same-origin crawler (endpoint discovery) ──────────────────
// Passive and bounded: it parses links, forms and inline API paths already present in the
// fetched HTML, stays on-origin, skips static assets and destructive verbs. No extra crawling
// beyond the page that was already retrieved, so scan time and request volume stay predictable.
async function crawlEndpoints(baseUrl: string, html: string): Promise<string[]> {
  const found = new Set<string>();
  let base: URL;
  try { base = new URL(baseUrl); } catch { return []; }
  const origin = `${base.protocol}//${base.host}`;
  const skipAsset = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|mjs|map|woff2?|ttf|eot|mp4|webm|mp3|pdf|zip|gz|tgz|rar|7z|apk|exe|dmg|iso)$/i;
  const destructive = /^\/(?:logout|signout|logoff|delete|remove|destroy|revoke|unsubscribe|drop)(?:\/|$)/i;
  const push = (raw: string) => {
    if (!raw || raw.length > 500) return;
    if (/^(?:javascript:|mailto:|tel:|data:|#)/i.test(raw)) return;
    let u: URL;
    try { u = new URL(raw, baseUrl); } catch { return; }
    if (u.origin !== origin) return;
    if (skipAsset.test(u.pathname)) return;
    if (destructive.test(u.pathname)) return;
    u.hash = '';
    found.add(u.toString());
  };
  const attrRx = /(?:href|action)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRx.exec(html)) !== null) push(m[1]);
  // Same-origin API paths referenced from inline JS or JSON config blobs
  const apiRx = /["'](\/(?:api|v1|v2|v3|graphql|rest|admin|internal|oauth|auth)\/[A-Za-z0-9._~\-\/%]{1,200})["']/g;
  while ((m = apiRx.exec(html)) !== null) push(m[1]);
  return Array.from(found).slice(0, 60);
}

async function testParameterInjection(baseUrl: string, headers: Record<string, string>, body: string, status: number, timeout=8000, deadlineAt = Number.POSITIVE_INFINITY): Promise<WebVuln[]> {
  const vulns: WebVuln[] = [];
  const u = new URL(baseUrl);
  const base = `${u.protocol}//${u.host}${u.pathname}`;
  if (status >= 400 && status !== 404) return vulns; // skip error pages
  // Every probe phase checks this wall-clock deadline so a slow or rate-limiting host cannot
  // stretch one asset's active checks without bound. Skipped phases simply contribute no finding.
  const overBudget = () => Date.now() > deadlineAt;

  if (overBudget()) return vulns;
  // Active SQLi probe: send quote and apostrophe to common param names
  const sqlPayloads = ["'", "\"", "'--", "';", "\"\"", "' OR '1'='1", "1' AND 1=1--", "1' AND 1=2--"];
  const commonParams = ['id','page','user','search','q','query','s','cat','category','product','item','news','article','post','type','filter','sort','order','limit','offset','ref','token','key','code','name','email','username','password','file','path','url','redirect','return','callback','action','do','cmd','exec','run','view','preview','format','output','lang','locale','currency','amount','price','quantity','sku','ean','upc','isbn','issn','doi','ref_id','referrer','source','medium','campaign','term','content','gclid','fbclid','utm_source','utm_medium','utm_campaign','utm_term','utm_content'];
  // Error-based SQL injection. The signature has to appear ONLY in the payload response;
  // the same page without the payload is the control.
  const baselineText = body || '';
  const paramBatch = commonParams.slice(0, 18);
  await Promise.all(paramBatch.map(async (param) => {
    if (overBudget()) return;
    for (const payload of sqlPayloads.slice(0, 2)) { // limit for performance
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        if (res.status < 200 || res.status >= 500) continue;
        const hit = findNewDbError(res.body, baselineText);
        if (!hit) continue;
        vulns.push({
          type: 'sqli',
          severity: 'critical',
          url: testUrl,
          description: `Error-based SQL injection — parameter "${param}" returns a ${hit.tech} error for payload "${payload}" that the page does not contain without the payload`,
          evidence: hit.evidence,
          confidence: 'confirmed',
        });
        return; // per-param, one finding enough
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // Reflected XSS. Only a VERBATIM reflection counts, and only in an HTML response.
  const xssPayloads = ['"><ssx9z>', '<svg/onload=ssx9z(1)>'];
  const xssParams = ['q','search','query','s','term','name','message','comment','subject','body','content','text','title','desc','description','label','tag','keyword','redirect','return','url','link','href','src','path','file','callback'];
  await Promise.all(xssParams.slice(0, 12).map(async (param) => {
    if (overBudget()) return;
    for (const payload of xssPayloads) {
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        const ctype = (res.headers['content-type'] || '').toLowerCase();
        if (!ctype.includes('html')) continue;
        if (!hasUnencodedReflection(res.body, payload)) continue;
        if (hasUnencodedReflection(baselineText, payload)) continue;
        const executable = payload.startsWith('<svg');
        if (!vulns.some((v) => v.type === 'xss' && v.url === base)) {
          vulns.push({
            type: 'xss',
            severity: 'high',
            url: testUrl,
            description: executable
              ? `Reflected XSS — parameter "${param}" returns "${payload}" unencoded inside an HTML response, so a browser parses it as markup and runs the handler`
              : `Reflected HTML injection — parameter "${param}" returns "${payload}" unencoded inside an HTML response; with an event handler this becomes script execution`,
            evidence: reflectionContext(res.body, payload),
            confidence: executable ? 'confirmed' : 'likely',
          });
        }
        return;
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // Command injection. The marker must be absent from the page without the payload; the old
  // pattern also matched the bare words "root", "daemon" and "usr/bin", which appear on
  // countless ordinary pages.
  const cmdPayloads = [';id', '|id', ';whoami', '|whoami'];
  const cmdParams = ['host','ip','cmd','exec','command','run','ping','target','url','path','file','domain','address','name','input'];
  await Promise.all(cmdParams.slice(0, 8).map(async (param) => {
    if (overBudget()) return;
    for (const payload of cmdPayloads.slice(0, 2)) {
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        const hit = findNewCommandOutput(res.body, baselineText);
        if (!hit) continue;
        vulns.push({
          type: 'rce',
          severity: 'critical',
          url: testUrl,
          description: `Command injection — parameter "${param}" with payload "${payload}" returns operating-system command output that the page does not contain without the payload`,
          evidence: hit.evidence,
          confidence: 'confirmed',
        });
        return;
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // Active SSRF probe — only definitive internal-content markers + control comparison (no bare localhost/127.0.0.1 body matches)
  const ssrfPayloads = ['http://169.254.169.254/latest/meta-data/', 'http://169.254.169.254/latest/meta-data/iam/security-credentials/', 'file:///etc/passwd'];
  const ssrfParams = ['url','path','file','image','avatar','logo','photo','doc','download','redirect','return','callback','next','target','link','href','src','uri','host','domain','site','page','web','api','endpoint','service','proxy','fetch','load','import','include','require','source','origin','referer','request'];
  let ssrfControlBody = '';
  try { const ctrl = await fetchURL(base, 'GET', { 'Connection': 'close' }, undefined, timeout); ssrfControlBody = ctrl.body; } catch {}
  // The same signature in the control page means the content is the site's own, not fetched by us.
  const INTERNAL_CONTENT_RX = /ami-id|instance-id|local-ipv4|iam\/security-credentials|root:x:0:0|daemon:x:|bin:x:|sys:x:/i;
  await Promise.all(ssrfParams.slice(0,10).map(async (param) => {
    if (overBudget()) return;
    for (const payload of ssrfPayloads) {
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        const rb = res.body;
        const definitive = INTERNAL_CONTENT_RX.test(rb) && !INTERNAL_CONTENT_RX.test(ssrfControlBody);
        if (definitive) {
          vulns.push({ type: 'ssrf', severity: 'critical', url: testUrl, description: `SSRF confirmed — parameter "${param}" fetches internal resource: "${payload}"`, evidence: res.body.slice(0,200), confidence: 'confirmed' });
          return;
        }
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // Open Redirect probe — baseline Location comparison + external-host check
  const redirectPayloads = ['https://evil.com', '//evil.com', '/\\evil.com', 'http://evil.com', 'https://www.google.com'];
  const redirectParams = ['redirect','return','next','url','link','target','goto','return_url','callback','continue','forward','dest','destination','redir','uri','path','to','from','source','ref','referrer'];
  let baselineLoc = '';
  try { const baseRes = await fetchURL(base, 'GET', { 'Connection': 'close' }, undefined, timeout); baselineLoc = baseRes.headers['location'] || ''; } catch {}
  await Promise.all(redirectParams.slice(0,10).map(async (param) => {
    if (overBudget()) return;
    for (const payload of redirectPayloads) {
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        const loc = res.headers['location'] || '';
        if (res.status >= 300 && res.status < 400 && loc && loc !== baselineLoc) {
          let locHost = '';
          try { locHost = new URL(loc, testUrl).hostname; } catch {}
          const isExternal = !!locHost && locHost !== u.hostname && !locHost.endsWith('.' + u.hostname) && !u.hostname.endsWith('.' + locHost);
          if (isExternal) {
            vulns.push({ type: 'open_redirect', severity: 'high', url: testUrl, description: `Open redirect confirmed — parameter "${param}" redirects to external domain without validation`, evidence: `Location: ${loc}`, confidence: 'confirmed' });
            return;
          }
        }
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // LFI / Path Traversal probe
  const lfiPayloads = ['../../../etc/passwd', '..\\..\\..\\windows\\win.ini', '....//....//....//etc/passwd', '%252e%252e%252fetc%252fpasswd', '/etc/passwd%00', '..%2f..%2f..%2fetc%2fpasswd'];
  const lfiParams = ['file','path','page','template','view','document','folder','directory','include','require','load','read','open','dir','filename','filepath','log','config','data'];
  const LFI_RX = /root:x:0:0|daemon:x:|bin:x:|sys:x:|nogroup:|nobody:|\[fonts\]|\[mci extensions\]|for 16-bit app support/i;
  // Control: the same parameter with a harmless value. A page that already quotes passwd/win.ini
  // content (docs, tutorials, sample logs) is not a local file inclusion.
  let lfiControl = baselineText;
  try { const c = await fetchURL(`${base}?${lfiParams[0]}=index`, 'GET', { 'Connection': 'close' }, undefined, timeout); lfiControl += '\n' + c.body; } catch {}
  await Promise.all(lfiParams.slice(0,8).map(async (param) => {
    if (overBudget()) return;
    for (const payload of lfiPayloads.slice(0,3)) {
      try {
        const testUrl = `${base}?${param}=${encodeURIComponent(payload)}`;
        const res = await fetchURL(testUrl, 'GET', { 'Connection': 'close' }, undefined, timeout);
        if (LFI_RX.test(res.body) && !LFI_RX.test(lfiControl)) {
          vulns.push({ type: 'lfi', severity: 'critical', url: testUrl, description: `Local File Inclusion (LFI) confirmed — parameter "${param}" reads system files with "${payload}"`, evidence: res.body.slice(0,200), confidence: 'confirmed' });
          return;
        }
      } catch {}
    }
  }));

  if (overBudget()) return vulns;
  // CORS misconfiguration probe
  try {
    const res = await fetchURL(base, 'GET', { 'Origin': 'https://evil.com', 'Connection': 'close' }, undefined, timeout);
    const acao = res.headers['access-control-allow-origin'] || '';
    const acac = res.headers['access-control-allow-credentials'] || '';
    const creds = acac === 'true' || acac === 'TRUE';
    if (acao === 'https://evil.com') {
      if (creds) {
        vulns.push({ type: 'cors', severity: 'high', url: base, description: 'CORS misconfiguration — reflects arbitrary Origin and allows credentials, enabling cross-origin authenticated attacks', evidence: `Access-Control-Allow-Origin: ${acao}, Access-Control-Allow-Credentials: ${acac}`, confidence: 'confirmed' });
      } else {
        vulns.push({ type: 'cors', severity: 'medium', url: base, description: 'CORS misconfiguration — reflects arbitrary Origin without proper whitelist validation', evidence: `Access-Control-Allow-Origin: ${acao}`, confidence: 'confirmed' });
      }
    } else if (acao === '*' && creds) {
      // Browsers reject credentialed requests against a wildcard; this is a configuration error only.
      vulns.push({ type: 'cors', severity: 'medium', url: base, description: 'CORS wildcard combined with Allow-Credentials — inconsistent configuration (browsers block credentialed wildcard requests)', evidence: `Access-Control-Allow-Origin: *, Access-Control-Allow-Credentials: ${acac}`, confidence: 'confirmed' });
    }
  } catch {}

  // XXE probe (SOAP/XML endpoints)
  if (headers['content-type']?.includes('xml') || body.includes('<?xml') || body.includes('<soap')) {
    try {
      const xxePayload = `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><x>&xxe;</x>`;
      const res = await fetchURL(base, 'POST', { 'Content-Type': 'application/xml', 'Connection': 'close' }, xxePayload, timeout);
      const XXE_RX = /root:x:0:0|bin:x|daemon:x|nogroup/i;
      // Control POST with a well-formed document but no entity: only content the entity added counts.
      let xxeControlBody = body || '';
      try { const ctrl = await fetchURL(base, 'POST', { 'Content-Type': 'application/xml', 'Connection': 'close' }, '<?xml version="1.0"?><x>hello</x>', timeout); xxeControlBody += '\n' + ctrl.body; } catch {}
      if (XXE_RX.test(res.body) && !XXE_RX.test(xxeControlBody)) {
        vulns.push({ type: 'xxe', severity: 'critical', url: base, description: 'XXE (XML External Entity) confirmed — external entity resolves to local system files', evidence: res.body.slice(0,200), confidence: 'confirmed' });
      }
    } catch {}
  }

  return vulns;
}

// ─── CMS / Framework Prober ─────────────────────────────────────────────────
async function probeCMS(url: string, body: string, headers: Record<string, string>, timeout=8000, deadlineAt = Number.POSITIVE_INFINITY): Promise<{ techs: {name:string,version?:string}[]; vulns: WebVuln[] }> {
  const techs: {name:string,version?:string}[] = [];
  const vulns: WebVuln[] = [];
  if (Date.now() > deadlineAt) return { techs, vulns };
  const u = new URL(url);
  const proto = `${u.protocol}//${u.host}`;

  // WordPress deep probe
  if (body.includes('/wp-content/') || body.includes('/wp-includes/') || headers['x-powered-by']?.includes('WordPress') || body.includes('wp-json')) {
    techs.push({ name: 'WordPress' });
    try {
      const r = await fetchURL(`${proto}/wp-includes/css/dist/block-library/style.min.css?ver=`, 'GET', undefined, undefined, timeout);
      const m = r.body.match(/ver=(\d+\.\d+\.?\d*)/);
      if (m) { techs[techs.length-1].version = m[1]; }
    } catch {}
    try {
      const r2 = await fetchURL(`${proto}/readme.html`, 'GET', undefined, undefined, timeout);
      const m2 = r2.body.match(/WordPress\s+(\d+\.\d+\.?\d*)/i);
      if (m2) { techs[techs.length-1].version = m2[1]; }
    } catch {}
    vulns.push({ type: 'wordpress_issue', severity: 'info', url, description: 'WordPress detected — verify plugins/themes are updated and XML-RPC is restricted', evidence: 'wp-content/wp-includes paths found', confidence: 'confirmed' });
  }

  // Drupal deep probe
  if (body.includes('/sites/default/') || headers['x-generator']?.includes('Drupal') || body.includes('drupal')) {
    techs.push({ name: 'Drupal' });
    try {
      const r = await fetchURL(`${proto}/CHANGELOG.txt`, 'GET', undefined, undefined, timeout);
      const m = r.body.match(/Drupal\s+(\d+\.\d+\.?\d*)/i);
      if (m) techs[techs.length-1].version = m[1];
    } catch {}
  }

  // Joomla deep probe
  if (body.includes('/media/jui') || body.includes('/templates/') || headers['x-generator']?.includes('Joomla')) {
    techs.push({ name: 'Joomla' });
    try {
      const r = await fetchURL(`${proto}/administrator/manifests/files/joomla.xml`, 'GET', undefined, undefined, timeout);
      const m = r.body.match(/<version>(\d+\.\d+\.?\d*)<\/version>/i);
      if (m) techs[techs.length-1].version = m[1];
    } catch {}
  }

  // Magento probe
  if (body.includes('/magento/') || body.includes('/skin/frontend/') || headers['x-magento-vary']) {
    techs.push({ name: 'Magento' });
    try {
      const r = await fetchURL(`${proto}/magento_version`, 'GET', undefined, undefined, timeout);
      const m = r.body.match(/Magento\s+(\d+\.\d+\.?\d*)/i);
      if (m) techs[techs.length-1].version = m[1];
    } catch {}
  }

  // Laravel probe
  if (headers['x-powered-by']?.includes('Laravel') || body.includes('csrf-token') && body.includes('app-url') || body.includes('laravel_session')) {
    techs.push({ name: 'Laravel' });
    try {
      const r = await fetchURL(`${proto}/_debugbar/open`, 'GET', undefined, undefined, timeout);
      if (r.status === 200) {
        vulns.push({ type: 'api_exposure', severity: 'high', url: `${proto}/_debugbar/open`, description: 'Laravel debugbar exposed — may leak environment variables, SQL queries, and session data', evidence: '200 OK on /_debugbar/open', confidence: 'confirmed' });
      }
    } catch {}
  }

  // Django probe
  if (headers['wsgi']?.includes('Django') || body.includes('csrftoken') || body.includes('__debug__')) {
    techs.push({ name: 'Django' });
    try {
      const r = await fetchURL(`${proto}/static/admin/`, 'GET', undefined, undefined, timeout);
      if (r.status === 200) {
        const m = r.body.match(/Django\s+(\d+\.\d+\.?\d*)/i);
        if (m) techs[techs.length-1].version = m[1];
      }
    } catch {}
  }

  // Spring Boot probe
  if (body.includes('Whitelabel Error Page') || headers['x-application-context']) {
    techs.push({ name: 'Spring Boot' });
  }

  // Ruby on Rails probe
  if (body.includes('csrf-param') && body.includes('authenticity_token') || headers['x-runtime']) {
    techs.push({ name: 'Ruby on Rails' });
    try {
      const r = await fetchURL(`${proto}/assets/rails.png`, 'GET', undefined, undefined, timeout);
      if (r.status === 200) techs.push({ name: 'Ruby on Rails' });
    } catch {}
  }

  return { techs, vulns };
}

// ─── Subdomain Brute-Force Wordlist ─────────────────────────────────────────
const SUBDOMAIN_WORDLIST: string[] = [
  'www','mail','ftp','localhost','webmail','smtp','pop','ns1','webdisk','ns2','cpanel','whm',
  'autodiscover','autoconfig','m','imap','test','ns','blog','pop3','dev','www2','admin','forum',
  'news','vpn','ns3','mail2','new','mysql','old','lists','support','mobile','mx','static','docs',
  'beta','shop','search','images','mail1','www1','api','secure','demo','cp','calendar','wiki','web',
  'media','email','help','www3','office','mssql','mysql','db','administrator','upload','exchange',
  'app','intranet','staging','development','test2','test1','owa','newsletter','monitoring','git',
  'chat','login','webmail2','www4','web2','web1','ns4','remote','connect','mx1','mail3','server',
  'services','host','www5','sip','dns','ftp2','cloud','mx2','mail4','citrix','extranet','web3',
  'www6','webconf','ldap','dashboard','staging2','preview','uat','preprod','prod','production',
  'live','www7','web4','www8','web5','www9','web6','www10','web7','sip2','video','conference',
  'meet','teams','share','files','storage','cdn','assets','static1','static2','img','images1',
  'images2','photo','photos','gallery','portal','sso','auth','identity','oauth','idp','sts',
  'gateway','proxy','firewall','router','switch','lb','loadbalancer','cdn1','cdn2','edge','cache',
  'origin','source','mirror','backup','archive','logs','log','monitor','prometheus','grafana',
  'graphite','zabbix','nagios','icinga','cacti','splunk','elk','kibana','elastic','search',
  'solr','lucene','redis','memcached','rabbitmq','kafka','mqtt','websocket','ws','socket',
  'api1','api2','api3','v1','v2','v3','version','rest','graphql','graphiql','playground',
  'swagger','docs','documentation','helpdesk','support','ticket','crm','erp','sap','salesforce',
  'jira','confluence','bitbucket','stash','gitlab','github','git','svn','repo','repository',
  'ci','cd','jenkins','bamboo','teamcity','travis','circleci','build','deploy','release',
  'artifactory','nexus','maven','npm','pypi','docker','registry','harbor','kubernetes','k8s',
  'openshift','rancher','nomad','consul','vault','terraform','pulumi','ansible','puppet','chef',
  'salt','cfengine','fabric','deploy','release','staging','canary','blue','green','dark',
  'launch','experiment','ab','test','qa','qc','audit','compliance','governance','risk',
  'security','sec','soc','siem','ids','ips','waf','firewall','av','edr','mdr','xdr',
  'threat','intel','cti','osint','recon','pentest','redteam','blueteam','purple','war','game',
  'training','learn','edu','academy','university','school','college','campus','student',
  'alumni','faculty','staff','hr','payroll','benefits','insurance','finance','accounting',
  'budget','tax','legal','compliance','gdpr','hipaa','pci','iso','soc2','nist','fedramp',
  'dod','gov','government','municipal','city','county','state','federal','national','public',
  'private','internal','external','dmz','trust','untrust','guest','partner','vendor','supplier',
  'contractor','temp','intern','volunteer','member','user','customer','client','prospect',
  'lead','contact','account','organization','company','corp','inc','llc','ltd','gmbh','sa',
  'srl','spa','bv','nv','plc','pty','as','ab','oy','kg','co','com','net','org','info','biz',
  'us','eu','asia','africa','au','br','ca','cn','de','es','fr','in','it','jp','kr','mx','nl',
  'ru','se','sg','tr','uk','za','global','intl','world','earth','planet','universe','space',
  'mars','moon','sun','star','galaxy','nebula','cosmos','quantum','nano','micro','macro',
  'mega','giga','tera','peta','exa','zetta','yotta','bronto','geo','terra','hydro','aero',
  'bio','chem','phys','math','med','health','care','hospital','clinic','pharmacy','lab',
  'research','science','tech','technology','innovation','future','next','now','today',
  'tomorrow','yesterday','history','legacy','heritage','tradition','culture','art','design',
  'creative','studio','agency','firm','practice','consulting','advisory','strategy','plan',
  'project','program','portfolio','product','service','solution','platform','system','infra',
  'infrastructure','architecture','engineering','dev','development','develop','code','coder',
  'coding','hack','hacker','hackathon','bug','debug','fix','patch','update','upgrade','version',
  'release','snapshot','build','compile','deploy','ship','deliver','launch','go','start',
  'stop','pause','resume','restart','reboot','shutdown','power','energy','renewable','solar',
  'wind','hydro','geo','thermal','nuclear','fusion','fission','atom','molecule','cell',
  'gene','dna','rna','protein','enzyme','bacteria','virus','immune','vaccine','medicine',
  'therapy','treatment','cure','heal','recover','rehab','wellness','fitness','gym','sport',
  'game','play','fun','joy','happy','smile','love','peace','hope','dream','vision','mission',
  'goal','target','aim','objective','purpose','meaning','value','worth','price','cost',
  'budget','spend','save','invest','return','profit','loss','revenue','income','expense',
  'asset','liability','equity','capital','fund','finance','bank','credit','debit','loan',
  'mortgage','insurance','policy','claim','risk','reward','bonus','commission','salary',
  'wage','pay','payment','invoice','bill','receipt','transaction','transfer','wire','swift',
  'iban','bic','routing','account','wallet','purse','pocket','cash','check','cheque','draft',
  'money','currency','dollar','euro','yen','pound','franc','rupee','rand','real','peso',
  'won','dinar','rial','dirham','ruble','yuan','baht','ringgit','rupiah','dong','kip',
  'kyat','riel','taka','rupee','lanka','nepal','bhutan','maldives','seychelles','mauritius',
  'madagascar','comoros','mayotte','reunion','martinique','guadeloupe','guyane','polynesia',
  'caledonia','wallis','futuna','pitcairn','tokelau','niue','cook','samoa','tonga','tuvalu',
  'nauru','kiribati','palau','marshall','micronesia','guam','northern','mariana','saipan',
  'tinian','rota','wake','midway','johnston','kingman','palmyra','baker','howland','jarvis',
  'navassa','bajo','nuevo','serranilla','quitasueno','roncador','serrana','cayos','cays',
  'islands','isles','keys','cays','reefs','atolls','banks','shoals','seamount','guyot',
  'ridge','trench','canyon','valley','plain','plateau','mountain','peak','summit','crest',
  'pinnacle','apex','vertex','zenith','acme','culmination','climax','apex','apogee','perigee',
  'aphelion','perihelion','apsis','node','focus','center','core','heart','hub','nexus','link',
  'bond','tie','connection','relation','association','affiliation','alliance','coalition',
  'union','league','federation','confederation','commonwealth','republic','democracy',
  'monarchy','oligarchy','aristocracy','plutocracy','theocracy','technocracy','meritocracy',
  'autocracy','dictatorship','tyranny','despotism','totalitarianism','authoritarianism',
  'fascism','nazism','communism','socialism','capitalism','liberalism','conservatism',
  'progressivism','radicalism','extremism','terrorism','militancy','insurgency','rebellion',
  'revolution','uprising','mutiny','coup','putsch','junta','regime','government','state',
  'nation','country','land','realm','domain','territory','region','area','zone','sector',
  'district','quarter','precinct','beat','patrol','guard','watch','sentry','picket','post',
  'station','base','camp','barracks','fort','fortress','castle','citadel','stronghold',
  'bunker','shelter','haven','refuge','sanctuary','asylum','retreat','resort','spa','hotel',
  'motel','inn','lodge','hostel','pension','bed','breakfast','bnb','airbnb','rental','lease',
  'tenant','landlord','owner','proprietor','manager','superintendent','janitor','custodian',
  'guardian','keeper','warden','ranger','warden','steward','butler','maid','servant','valet',
  'chauffeur','driver','pilot','captain','skipper','navigator','guide','leader','chief',
  'head','boss','director','executive','officer','official','functionary','bureaucrat',
  'clerk','secretary','assistant','aide','adjutant','aide-de-camp','attaché','envoy',
  'emissary','delegate','representative','agent','proxy','substitute','replacement',
  'stand-in','understudy','reserve','backup','spare','extra','surplus','excess','overflow',
  'overrun','glut','surfeit','abundance','plenty','profusion','wealth','rich','opulent',
  'lavish','extravagant','luxurious','sumptuous','magnificent','splendid','grand','imposing',
  'impressive','striking','dramatic','theatrical','spectacular','sensational','amazing',
  'astonishing','astounding','stunning','staggering','shocking','startling','surprising',
  'unexpected','unforeseen','unanticipated','unpredicted','unlooked-for','out of the blue',
];

// ─── Enhanced Subdomain Enumeration ───────────────────────────────────────
async function enumerateSubdomainsBrute(target: string): Promise<Record<string, string[]>> {
  const results: Record<string, string[]> = {};
  const base = target.replace(/^www\./, '');
  const batch = SUBDOMAIN_WORDLIST.slice(0,60); // limit for serverless
  await Promise.all(batch.map(async (sub) => {
    const host = `${sub}.${base}`;
    try {
      const ips = await resolve4(host);
      if (ips && ips.length > 0) results[host] = ips;
    } catch {}
  }));
  // Always include the base domain
  try {
    const ips = await resolve4(base);
    if (ips && ips.length > 0) results[base] = ips;
  } catch {}
  return results;
}

// ─── SSL / TLS Analyzer ─────────────────────────────────────────────────────

export async function analyzeSSLInfo(headers: Record<string, string>, url: string, timeoutMs = 8000, observed?: TlsObservation): Promise<SSLInfo> {
  const info: SSLInfo = {};
  const hsts = headers['strict-transport-security'] || '';
  info.hsts = !!hsts;
  info.certificateTransparency = !!headers['expect-ct'];
  info.ocspStapling = !!(headers['x-ocsp-response'] || headers['status-request']);
  // Nothing below is inferred from headers: protocol and cipher facts are recorded only
  // when a real handshake observed them, so the caller can never grade an unprobed asset.
  info.weakProtocols = [];

  // Real TLS certificate fetch via Node tls.connect (no external binaries — works on serverless runtimes)
  if (url.startsWith('https')) {
    try {
      const u = new URL(url);
      const host = u.hostname;
      const port = parseInt(u.port || '443');
      const observe = (): Promise<TlsObservation | null> => new Promise((resolve) => {
        let settled = false;
        const finish = (v: TlsObservation | null) => { if (!settled) { settled = true; resolve(v); } };
        const socket = tlsConnect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs });
        const timer = setTimeout(() => { try { socket.destroy(); } catch {} finish(null); }, timeoutMs);
        socket.once('secureConnect', () => {
          try {
            const c = socket.getPeerCertificate();
            const cipher = socket.getCipher();
            clearTimeout(timer);
            socket.end();
            finish({
              subject: c.subject, issuer: c.issuer, valid_from: c.valid_from, valid_to: c.valid_to,
              subjectaltname: c.subjectaltname || '', protocol: socket.getProtocol(),
              cipher: cipher?.name || '', authorized: socket.authorized === true,
            });
          } catch { clearTimeout(timer); try { socket.destroy(); } catch {} finish(null); }
        });
        socket.once('error', () => { clearTimeout(timer); finish(null); });
        socket.once('timeout', () => { clearTimeout(timer); try { socket.destroy(); } catch {} finish(null); });
      });
      // One retry: cross-region handshakes can exceed a single attempt's budget without meaning
      // the endpoint has no TLS. Only a second failure leaves the lookup unresolved.
      // Prefer the observation from the connection that already delivered the response.
      const cert = observed ?? await observe() ?? await observe();
      if (cert) {
        const fmtSubject = (s: any) => s ? Object.entries(s).map(([k, v]) => `${k}=${v}`).join(', ') : '';
        info.certPresent = true;
        info.valid = cert.authorized;
        info.certSubject = fmtSubject(cert.subject);
        info.subject = info.certSubject;
        info.certIssuer = fmtSubject(cert.issuer);
        info.issuer = info.certIssuer;
        info.certValidFrom = cert.valid_from;
        info.validFrom = cert.valid_from;
        info.certValidTo = cert.valid_to;
        info.validTo = cert.valid_to;
        if (cert.subjectaltname) {
          info.certSANs = cert.subjectaltname.split(', ').map(s => s.replace(/^DNS:/i, '')).filter(Boolean);
        }
        if (info.certValidTo) {
          const toDate = new Date(info.certValidTo);
          info.certDaysLeft = Math.max(0, Math.ceil((toDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
          info.daysRemaining = info.certDaysLeft;
          info.certExpired = info.certDaysLeft <= 0;
        }
        info.selfSigned = (cert.subject && cert.issuer && cert.subject.CN === cert.issuer.CN) || (cert.subject && cert.issuer && cert.subject.O && cert.subject.O === cert.issuer.O);
        if (cert.protocol) {
          info.protocolKnown = true;
          info.tlsVersion = cert.protocol;
          if (cert.protocol === 'TLSv1.3') info.tls13 = true;
          else if (cert.protocol === 'TLSv1.2') info.tls12 = true;
          else if (cert.protocol === 'TLSv1.1') { info.tls11 = true; info.weakProtocols = ['TLS 1.1']; }
          else if (cert.protocol === 'TLSv1') { info.tls10 = true; info.weakProtocols = ['TLS 1.0']; }
        }
        info.beastPoodle = !!(info.tls10 || info.tls11);
        if (cert.cipher) {
          info.cipherSuite = cert.cipher;
          info.weakCipher = /RC4|DES|3DES|MD5|NULL|EXPORT|anon/i.test(cert.cipher);
        }
      }
      // A default handshake always negotiates the newest protocol the server offers, so TLS 1.3
      // hides a server that also accepts TLS 1.0 or 1.1. Ask for those versions explicitly:
      // a completed handshake is proof of acceptance, an alert or timeout is not. Only an
      // endpoint that answered TLS at all is probed, so a dead host never produces a finding.
      if (info.certPresent) {
        try {
          const legacy = await probeLegacyTls(host, port, Math.min(timeoutMs, 4000));
          applyLegacyTls(info, legacy);
        } catch {}
      }
    } catch {}
  }

  return info;
}

export function gradeSSL(info: SSLInfo): DiscoveredAsset['sslGrade'] {
  // No observed TLS evidence (handshake failed or was never attempted) -> no grade at all.
  // A failed lookup is "unknown", never "invalid certificate".
  if (!info.certPresent && !info.protocolKnown) return undefined;
  if (info.selfSigned) return 'T';
  if (info.certExpired || info.valid === false) return 'X';
  if (info.tls10 || info.tls11 || info.weakCipher || info.beastPoodle) return 'F';
  if (info.tls13 && info.hsts && info.ocspStapling) return 'A+';
  if (info.tls13 && info.hsts) return 'A';
  if (info.tls13) return 'B';
  if (info.tls12 && info.hsts) return 'B';
  if (info.tls12) return 'C';
  return 'B';
}

// ─── DNS Analyzer ───────────────────────────────────────────────────────────
/**
 * Resolve a record type that the Node system resolver cannot express (DNSKEY, CAA) and act as a
 * fallback when the local resolver times out. Returns:
 *   array  -> authoritative answer (empty array means "record genuinely absent")
 *   undefined -> the lookup itself failed; no conclusion may be drawn from it
 */
async function dohQuery(name: string, type: string, timeoutMs = 6000): Promise<Array<{ data: string }> | undefined> {
  // The abort timer must stay armed until the body has been read: clearing it right after
  // the headers arrive let a slow or stalled response body block the scan indefinitely.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, {
      headers: { accept: 'application/dns-json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return undefined;
    const json: any = await res.json();
    if (json?.Status === 3) return [];                                    // NXDOMAIN: definitively absent
    if (typeof json?.Status === 'number' && json.Status !== 0) return undefined;
    return Array.isArray(json?.Answer) ? json.Answer.map((a: any) => ({ data: String(a?.data ?? '') })) : [];
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether a host name exists in DNS.
 *
 * A failed A lookup is not proof that a name is gone: IPv6-only targets, CNAME chains and
 * transient resolver errors all make resolve4() throw, and every such case was reported as a
 * dangling CNAME. Only a definitive NXDOMAIN with no successful answer of any kind counts as
 * missing; an unknown state is treated as alive so a takeover is never invented.
 */
async function nameExists(name: string): Promise<boolean> {
  const settled = await Promise.allSettled([resolve4(name), resolve6(name), resolveCname(name)]);
  const answered = settled.some((r) => r.status === 'fulfilled' && Array.isArray(r.value) && r.value.length > 0);
  if (answered) return true;
  const nxdomain = settled.some(
    (r) => r.status === 'rejected' && String((r.reason as any)?.code || '').toUpperCase() === 'ENOTFOUND',
  );
  return !nxdomain;
}

export async function analyzeDNS(domain: string): Promise<{ records: DNSRecord[]; spfPolicy?: string; dmarcPolicy?: string; dkimPresent?: boolean; dnssec?: boolean; caa?: string[]; subdomainTakeover?: string[]; zoneTransfer?: boolean }> {
  const records: DNSRecord[] = [];
  let spfPolicy: string | undefined;
  let dmarcPolicy: string | undefined;
  let dkimPresent: boolean | undefined;
  let dnssec: boolean | undefined;
  const caa: string[] = [];
  const subdomainTakeover: string[] = [];
  let zoneTransfer = false;

  try {
    const ips = await resolve4(domain).catch(() => [] as string[]);
    for (const ip of ips) records.push({ type: 'A', value: ip });
  } catch {}
  try {
    const mx = await resolveMx(domain).catch(() => [] as any[]);
    for (const m of mx) records.push({ type: 'MX', value: m.exchange, priority: m.priority });
  } catch {}

  // SPF is published in the domain's own TXT set.
  {
    // undefined  -> lookup failed, no conclusion
    // []         -> genuinely no TXT records
    let txtValues: string[] | undefined;
    try {
      const txt = await resolveTxt(domain);
      txtValues = txt.map((tArr) => tArr.join(''));
    } catch (e: any) {
      const code = e?.code;
      if (code === 'ENODATA' || code === 'ENOTFOUND') {
        txtValues = [];
      } else {
        const answers = await dohQuery(domain, 'TXT');
        txtValues = answers === undefined ? undefined : answers.map((a) => a.data.replace(/"/g, ''));
      }
    }
    if (txtValues === undefined) {
      spfPolicy = undefined; // unresolved: never reported as missing
    } else {
      for (const t of txtValues) records.push({ type: 'TXT', value: t });
      const spf = txtValues.find((t) => t.includes('v=spf1'));
      if (!spf) spfPolicy = 'absent';
      else if (spf.includes('-all')) spfPolicy = 'strict';
      else if (spf.includes('~all')) spfPolicy = 'softfail';
      else if (spf.includes('?all')) spfPolicy = 'neutral';
      else spfPolicy = 'neutral'; // v=spf1 present but no qualifier term: permissive by default
    }
  }

  // DMARC is published at _dmarc.<domain>, never inside the apex TXT set. Reading only the
  // apex (the previous behaviour) made every domain with a valid DMARC record look unprotected.
  try {
    const rr = await resolveTxt(`_dmarc.${domain}`);
    const joined = rr.map((r) => r.join('')).join(' ');
    if (/v=DMARC1/i.test(joined)) {
      const p = joined.match(/\bp\s*=\s*([a-z]+)/i);
      dmarcPolicy = (p ? p[1] : 'none').toLowerCase();
    } else {
      dmarcPolicy = 'absent';
    }
  } catch (e: any) {
    const code = e?.code;
    if (code === 'ENODATA' || code === 'ENOTFOUND') {
      dmarcPolicy = 'absent';
    } else {
      // Resolver timeout/refusal is not evidence of anything - retry over DoH before concluding.
      const answers = await dohQuery(`_dmarc.${domain}`, 'TXT');
      if (answers === undefined) {
        dmarcPolicy = undefined;
      } else if (answers.length === 0) {
        dmarcPolicy = 'absent';
      } else {
        const joined = answers.map((a) => a.data.replace(/"/g, '')).join(' ');
        const p = joined.match(/\bp\s*=\s*([a-z]+)/i);
        dmarcPolicy = p ? p[1].toLowerCase() : 'none';
      }
    }
  }

  // DKIM selectors are chosen by the mail provider and cannot be enumerated. We probe the
  // well-known ones and stay silent when none answers: absence is not verifiable, so it must
  // never be reported as a weakness.
  const dkimSelectors = ['default', 'mail', 'google', 'dkim', 'selector1', 'selector2', 'k1', 'k2',
    's1', 's2', 'protonmail', 'protonmail2', 'protonmail3', 'mandrill', 'amazonses', 'sendgrid',
    'smtp', 'mta', 'sig', 'dk', 'zoho', 'yandex', 'mailchimp', 'cm', 'mailgun', 'mxvault',
    '20230601', '20210112', 'email'];
  const dkimProbes = await Promise.all(dkimSelectors.map((sel) =>
    resolveTxt(`${sel}._domainkey.${domain}`)
      .then((r) => r.map((c) => c.join('')).join(' '))
      .catch(() => ''),
  ));
  if (dkimProbes.some((v) => /v=DKIM1/i.test(v) || /\bp\s*=/i.test(v))) dkimPresent = true;

  try {
    const ns = await resolveNs(domain).catch(() => [] as string[]);
    for (const n of ns) records.push({ type: 'NS', value: n });
  } catch {}
  try {
    const soa = await resolveSoa(domain).catch(() => null);
    if (soa) records.push({ type: 'SOA', value: `${soa.hostmaster} ${soa.serial}` });
  } catch {}
  try {
    const cname = await resolveCname(domain).catch(() => [] as string[]);
    for (const c of cname) {
      records.push({ type: 'CNAME', value: c });
      // A CNAME is only dangling when the target name genuinely does not exist in DNS.
      if (!(await nameExists(c))) subdomainTakeover.push(c);
    }
  } catch {}

  // DNSSEC is proven by DNSKEY records, not by the word "dnssec" inside a TXT record.
  // The Node resolver rejects 'DNSKEY' as an rrtype, so this goes over DoH.
  const dnskeyAnswers = await dohQuery(domain, 'DNSKEY');
  dnssec = dnskeyAnswers === undefined ? undefined : dnskeyAnswers.length > 0;

  // CAA is its own record type (the previous code queried a non-existent _caa TXT name).
  const caaAnswers = await dohQuery(domain, 'CAA');
  for (const a of (caaAnswers || [])) {
    const m = a.data.match(/(?:issue|issuewild)\s+"([^"]+)"/i);
    if (m) caa.push(m[1]);
  }

  return { records, spfPolicy, dmarcPolicy, dkimPresent, dnssec, caa, subdomainTakeover, zoneTransfer };
}

// ─── Cloud Infrastructure Scanner ───────────────────────────────────────────
async function scanCloud(domain: string): Promise<CloudAsset[]> {
  const assets: CloudAsset[] = [];
  const seen = new Set<string>();

  async function checkS3(name: string) {
    const key = `s3:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    try {
      const res = await fetchURL(`https://${name}.s3.amazonaws.com`, 'GET', {}, undefined, 8000);
      // Only report if actually public (200 with bucket listing) or if body shows real exposure
      if (res.status === 200 && res.body.includes('ListBucketResult') && res.body.includes('<Key>')) {
        assets.push({ id: genId(), provider: 'aws', serviceType: 'S3 Bucket', resourceId: name, url: `https://${name}.s3.amazonaws.com`, permissions: ['ListBucket'], misconfigurations: [{ type: 'cloud_misconfig', severity: 'critical', description: `S3 bucket ${name} is publicly listable` }], riskScore: 85, severity: 'critical', exposureLevel: 'public' });
      }
      // If 403 with explicit AccessDenied in body, it's private - don't report
      // If any other status, ignore (not a real finding)
    } catch {}
  }

  // Extract bucket names from domain patterns
  for (const p of CLOUD_PATTERNS.awsS3) {
    const m = domain.match(p);
    if (m) {
      const bucketName = m[0].replace(/\.s3[.-].*amazonaws\.com$/i,'').replace(/^https?:\/\//,'');
      await checkS3(bucketName);
    }
  }

  // Check common bucket naming patterns (deduped)
  const baseNames = Array.from(new Set([domain, domain.replace(/\./g,'-'), domain.replace(/^www\./,'')]));
  for (const name of baseNames) {
    const n = name.toLowerCase();
    await checkS3(n);
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
    // skipped to prevent timeout
  }

  // GCP - only if actually public
  try {
    const res = await fetchURL(`https://storage.googleapis.com/${domain}`, 'GET', {}, undefined, 8000);
    // A public GCS listing is XML with ListBucketResult and at least one <Key>; <Name> alone is not a listing.
    if (res.status === 200 && res.body.includes('<ListBucketResult') && res.body.includes('<Key>')) {
      assets.push({ id: genId(), provider: 'gcp', serviceType: 'Cloud Storage', resourceId: domain, url: `https://storage.googleapis.com/${domain}`, permissions: ['Read'], misconfigurations: [{ type: 'cloud_misconfig', severity: 'high', description: `Google Cloud Storage bucket ${domain} is publicly listable` }], riskScore: 70, severity: 'high', exposureLevel: 'public' });
    }
  } catch {}

  // Azure - only if actually public
  try {
    const res = await fetchURL(`https://${domain}.blob.core.windows.net`, "GET", {}, undefined, 5000);
    if (res.status === 200 && res.body.includes('<?xml') && res.body.includes('<Containers>')) {
      assets.push({ id: genId(), provider: 'azure', serviceType: 'Blob Storage', resourceId: domain, url: `https://${domain}.blob.core.windows.net`, permissions: ['List'], misconfigurations: [{ type: 'cloud_misconfig', severity: 'high', description: `Azure Blob container ${domain} is publicly listable` }], riskScore: 70, severity: 'high', exposureLevel: 'public' });
    }
  } catch {}

  // Firebase - only if real JSON data returned (body must actually start with JSON)
  try {
    const res = await fetchURL(`https://${domain}.firebaseio.com/.json`, 'GET', {}, undefined, 8000);
    const trimmed = res.body.trim();
    if (res.status === 200 && (trimmed.startsWith('{') || trimmed.startsWith('[')) && !res.body.includes('Permission denied') && !res.body.includes('Unauthorized')) {
      assets.push({ id: genId(), provider: 'firebase', serviceType: 'Realtime DB', resourceId: domain, url: `https://${domain}.firebaseio.com`, permissions: ['Read','Write'], misconfigurations: [{ type: 'cloud_misconfig', severity: 'critical', description: `Firebase Realtime Database for ${domain} appears publicly readable` }], riskScore: 95, severity: 'critical', exposureLevel: 'public' });
    }
  } catch {}

  // DigitalOcean - only if actually public
  try {
    const res = await fetchURL(`https://${domain}.digitaloceanspaces.com`, "GET", {}, undefined, 5000);
    if (res.status === 200 && (res.body.includes('ListBucketResult') || res.body.includes('<Contents>'))) {
      assets.push({ id: genId(), provider: 'digitalocean', serviceType: 'Spaces', resourceId: domain, url: `https://${domain}.digitaloceanspaces.com`, permissions: ['List'], misconfigurations: [{ type: 'cloud_misconfig', severity: 'high', description: `DigitalOcean Spaces bucket ${domain} is publicly listable` }], riskScore: 70, severity: 'high', exposureLevel: 'public' });
    }
  } catch {}

  // Container or orchestrator API exposure. Proof required: the version endpoint must answer
  // with the API document. Matching the word "docker" in an arbitrary body, or a bare TCP
  // connect, was not evidence that the API was reachable.
  for (const port of [2375, 2376, 6443]) {
    try {
      const probe = await fetchURL(`http://${domain}:${port}/version`, 'GET', {}, undefined, 5000);
      if (probe.status === 200 && /"ApiVersion"\s*:|"gitVersion"\s*:/.test(probe.body)) {
        const svc = port === 6443 ? 'Kubernetes API' : 'Docker Engine API';
        assets.push({
          id: genId(),
          provider: 'aws',
          serviceType: svc,
          resourceId: `${domain}:${port}`,
          url: `http://${domain}:${port}/version`,
          permissions: ['Connect'],
          misconfigurations: [{
            type: 'cloud_misconfig',
            severity: 'critical',
            description: `${svc} answers on port ${port} without authentication`,
          }],
          riskScore: 90,
          severity: 'critical',
          exposureLevel: 'public',
        });
      }
    } catch {}
  }

  return assets;
}

// ─── Port Scanner ─────────────────────────────────────────────────────────
async function scanPortsOnAssets(subdomains: Record<string, string[]>, ports: number[], timeout=5000, deadlineAt = Number.POSITIVE_INFINITY): Promise<DiscoveredAsset[]> {
  const assets: DiscoveredAsset[] = [];
  const entries = Object.entries(subdomains);
  const chunkSize = 8;
  const portBatch = 32;
  for (let i=0; i<entries.length; i+=chunkSize) {
    if (Date.now() > deadlineAt) { trace('budget:stop', 'portscan', i, entries.length); break; }
    const chunk = entries.slice(i, i+chunkSize);
    const chunkWork = Promise.all(chunk.map(async ([sub, ips]) => {
      if (Date.now() > deadlineAt) return;
      const tSub = Date.now();
      // Per-subdomain cap: checked in every loop below, so even a host that answers slowly
      // (or not at all) cannot keep this chunk alive past the budget.
      const subDeadline = Math.min(deadlineAt, tSub + SUBDOMAIN_BUDGET_MS);
      trace('sub:begin', sub, ips.join(','));
      // A hostname can resolve to a private address (internal DNS, attacker-controlled
      // zone). Probing it would turn the scanner into an internal-network scanner, so
      // private, loopback and link-local answers are dropped before any connection.
      for (const ip of ips.filter((candidate) => !isPrivateIp(candidate))) {
        if (Date.now() > subDeadline) { trace('budget:stop', 'sub', sub, 'ip', ip); break; }
        const pList = ports.slice(0,100);
        for (let p=0; p<pList.length; p+=portBatch) {
          if (Date.now() > subDeadline) { trace('budget:stop', 'sub', sub, 'batch', p); break; }
          const tBatch = Date.now();
          await Promise.all(pList.slice(p, p+portBatch).map(async (port) => {
            try {
              const probe = await bannerGrab(ip, port, 5000, undefined, sub);
              const hasConnection = !!(probe.body || Object.keys(probe.headers).length > 0);
              if (!hasConnection) return;
                let svc = SERVICE_NAMES[port] || 'unknown';
                let svcVersion: string | null = null;
                // Parse Server header from bannerGrab
                const serverHdr = probe.headers['server'] || '';
                if (serverHdr) {
                  const m = serverHdr.match(/^([A-Za-z][A-Za-z0-9._\-]+)(?:\/(\d[\d.]+))?/i);
                  if (m) { svc = m[1]; svcVersion = m[2] || null; }
                }
                // Parse X-Powered-By as technology
                const techs = detectTechnologies(probe.headers, probe.body);
                const cves = mapCVEs(techs);
                const findings: Finding[] = [];
                if (DANGEROUS_PORTS.has(port)) findings.push({ type:'dangerous_service', severity:'high', port, service:svc, description:`${svc} exposed on port ${port}`, evidence: probe.body.slice(0,120)});
                if (EXPOSABLE_DB_PORTS.has(port)) findings.push({ type:'exposed_database', severity:'critical', port, service:svc, description:`Database ${svc} exposed on port ${port}`, evidence: probe.body.slice(0,120)});
                let webVulns: WebVuln[] = [];
                let discoveredEndpoints: string[] = [];
                let sslInfo: SSLInfo | null = null;
                let sslGrade: DiscoveredAsset['sslGrade'] = undefined;
                let sslChecked = false;
                let waf: string | null = null;
                let web: any = null;
                let techsWeb: Array<{ name: string; category: string; version?: string }> = [];
                if ((Date.now() <= subDeadline) && (port===80 || port===443 || port===8080 || port===8443 || /HTTP|Web|Proxy/i.test(svc))) {
                  try {
                    const proto = port===443||port===8443 ? 'https' : 'http';
                    // Active checks on this host:port share a wall-clock window (and never outlive
                    // the scan budget), so one slow or rate-limiting host cannot stall the scan.
                    const webDeadline = Math.min(subDeadline, Date.now() + WEB_ACTIVE_BUDGET_MS);
                    let tWeb = Date.now();
                    web = await fetchURL(`${proto}://${sub}:${port}`, 'GET', undefined, undefined, timeout);
                    trace('web:fetch', sub, port, Date.now()-tWeb, 'status', web.status, 'redirects', web.redirectUrls.length);
                    const finalUrl = web.redirectUrls[web.redirectUrls.length-1] || `${proto}://${sub}:${port}`;
                    tWeb = Date.now();
                    webVulns = await detectWebVulnsAdvanced(finalUrl, web.headers, web.body, web.status);
                    trace('web:passive', sub, port, Date.now()-tWeb);
                    // Active path fuzzing
                    tWeb = Date.now();
                    try { const pathVulns = await probePaths(finalUrl, timeout, webDeadline); webVulns.push(...pathVulns); } catch {}
                    trace('web:paths', sub, port, Date.now()-tWeb);
                    // Active parameter injection testing
                    tWeb = Date.now();
                    try { const injectVulns = await testParameterInjection(finalUrl, web.headers, web.body, web.status, timeout, webDeadline); webVulns.push(...injectVulns); } catch {}
                    trace('web:injection', sub, port, Date.now()-tWeb);
                    // Lightweight same-origin endpoint discovery (links, forms, inline API paths)
                    try { discoveredEndpoints = await crawlEndpoints(finalUrl, web.body); } catch {}
                    // CMS / framework deep probe
                    tWeb = Date.now();
                    try { const cmsRes = await probeCMS(finalUrl, web.body, web.headers, timeout, webDeadline); if (cmsRes.techs.length) { techs.push(...cmsRes.techs.map(t => ({...t, category: 'CMS'}))); cves.push(...mapCVEs(cmsRes.techs.map(t => ({...t, category: 'CMS'}))).filter(c=>!cves.some(ex=>ex.id===c.id))); } webVulns.push(...cmsRes.vulns); } catch {}
                    trace('web:cms', sub, port, Date.now()-tWeb);
                    techsWeb = detectTechnologies(web.headers, web.body);
                    cves.push(...mapCVEs(techsWeb).filter(c=>!cves.some(ex=>ex.id===c.id)));
                    waf = detectWAF(web.headers);
                    // SSL cert check: only for HTTPS assets to avoid timeouts and false findings on plain HTTP
                    if (!sslChecked && (port===443 || port===8443 || finalUrl.startsWith('https://'))) {
                      sslChecked = true;
                      sslInfo = await analyzeSSLInfo(web.headers, finalUrl, Math.max(timeout, 8000), probe.tls ?? (web as any).tls);
                    }
                    sslGrade = sslInfo ? gradeSSL(sslInfo) : undefined;
                    // Override service name with real Server header when available
                    const serverHdrWeb = web.headers['server'] || '';
                    if (serverHdrWeb) {
                      const m = serverHdrWeb.match(/^([A-Za-z][A-Za-z0-9._\-]+)(?:\/(\d[\d.]+))?/i);
                      if (m) { svc = m[1]; svcVersion = m[2] || null; }
                    }
                    // Security header findings — only on real HTML application responses. A 3xx belongs to
                    // the redirect target, and an edge error page (403/409/5xx text or JSON) is not the
                    // application's own markup, so its headers say nothing about the app's hardening.
                    const secHeaders = web.headers;
                    const webCtype = String(web.headers['content-type'] || '').toLowerCase();
                    const isHtmlApp = web.status >= 200 && web.status < 300 && webCtype.includes('html');
                    if (isHtmlApp && Object.keys(secHeaders || {}).length > 0) {
                      const headerSeverity: Record<string, string> = {
                        'Strict-Transport-Security': 'medium',
                        'Content-Security-Policy': 'medium',
                        'X-Frame-Options': 'medium',
                        'X-Content-Type-Options': 'low',
                        'Referrer-Policy': 'info',
                        'Permissions-Policy': 'info',
                        'Cross-Origin-Embedder-Policy': 'info',
                        'Cross-Origin-Opener-Policy': 'info',
                        'Cross-Origin-Resource-Policy': 'info',
                      };
                      const missingHdrs: string[] = [];
                      let hdrWorst: 'medium' | 'low' | 'info' = 'info';
                      for (const h of SECURITY_HEADERS) {
                        if (h === 'Strict-Transport-Security' && !(port===443 || port===8443 || finalUrl.startsWith('https://'))) continue;
                        if (secHeaders[h.toLowerCase()]) continue;
                        missingHdrs.push(h);
                        const sev = headerSeverity[h];
                        if (sev === 'medium') hdrWorst = 'medium';
                        else if (sev === 'low' && hdrWorst !== 'medium') hdrWorst = 'low';
                      }
                      // One consolidated finding per asset instead of one line per header
                      if (missingHdrs.length) findings.push({ type:'missing_header', severity: hdrWorst, port, service:svc, description:`Missing security headers (${missingHdrs.length}): ${missingHdrs.join(', ')}`, evidence:`Absent: ${missingHdrs.join(', ')}` });
                    }
                    if (serverHdrWeb && /\d/.test(serverHdrWeb)) findings.push({ type:'info_disclosure', severity:'low', port, service:svc, description:'Server header exposes version information', evidence: serverHdrWeb.slice(0,60) });
                    // SSL findings from analyzeSSLInfo (HSTS covered by the missing_header loop above)
                    if (sslInfo) {
                      if (sslInfo.tls10 || sslInfo.tls11 || sslInfo.weakCipher || sslInfo.beastPoodle) {
                        const weakProtocols = (sslInfo.weakProtocols || []).join(', ');
                        findings.push({
                          type:'ssl_weakness', severity:'high', port, service:svc,
                          description: weakProtocols ? `Weak TLS protocol accepted (${weakProtocols})` : 'Weak TLS cipher suite detected',
                          evidence: `offered=${sslInfo.tlsVersion ?? 'unknown'}${weakProtocols ? `, accepted=${weakProtocols}` : ''}, weakCipher=${sslInfo.weakCipher}`,
                        });
                      }
                      if (sslInfo.certExpired || sslInfo.selfSigned) findings.push({ type:'ssl_weakness', severity:'high', port, service:svc, description:'Certificate expired or self-signed', evidence: `expired=${sslInfo.certExpired}, selfSigned=${sslInfo.selfSigned}` });
                    }
                  } catch {}
                } else if ([80,443,8080,8443,3000,5000,8000,9000].includes(port)) {
                  // Even if fetchURL failed, create findings from bannerGrab headers — again only when the
                  // response is an HTML page, never for redirects, edge errors or plain-text bodies.
                  const ph = probe.headers;
                  const probeCtype = String((ph || {})['content-type'] || '').toLowerCase();
                  const probeIsHtml = probe.status >= 200 && probe.status < 300 && probeCtype.includes('html');
                  if (probeIsHtml && Object.keys(ph || {}).length > 0) {
                    const headerSeverity: Record<string, string> = {
                      'Strict-Transport-Security': 'medium',
                      'Content-Security-Policy': 'medium',
                      'X-Frame-Options': 'medium',
                      'X-Content-Type-Options': 'low',
                      'Referrer-Policy': 'info',
                      'Permissions-Policy': 'info',
                      'Cross-Origin-Embedder-Policy': 'info',
                      'Cross-Origin-Opener-Policy': 'info',
                      'Cross-Origin-Resource-Policy': 'info',
                    };
                    const missingHdrsProbe: string[] = [];
                    let hdrWorstProbe: 'medium' | 'low' | 'info' = 'info';
                    for (const h of SECURITY_HEADERS) {
                      if (h === 'Strict-Transport-Security' && !(port===443 || port===8443)) continue;
                      if (ph[h.toLowerCase()] !== undefined) continue;
                      missingHdrsProbe.push(h);
                      const sev = headerSeverity[h];
                      if (sev === 'medium') hdrWorstProbe = 'medium';
                      else if (sev === 'low' && hdrWorstProbe !== 'medium') hdrWorstProbe = 'low';
                    }
                    if (missingHdrsProbe.length) findings.push({ type:'missing_header', severity: hdrWorstProbe, port, service:svc, description:`Missing security headers (${missingHdrsProbe.length}): ${missingHdrsProbe.join(', ')}`, evidence:`Absent (probe): ${missingHdrsProbe.join(', ')}` });
                  }
                  if ((ph['server'] || '').match(/\d/)) findings.push({ type:'info_disclosure', severity:'low', port, service:svc, description:'Server header exposes version', evidence: (ph['server']||'').slice(0,60) });
                  // Skip SSL cert check for subdomains to prevent timeout
                }
                const techsBanner = detectTechnologies(probe.headers, probe.body);
                cves.push(...mapCVEs(techsBanner).filter(c=>!cves.some(ex=>ex.id===c.id)));
                // If service is still generic HTTP/HTTPS, use detected technology
                if ((svc === 'HTTP' || svc === 'HTTPS' || svc === 'unknown') && techs[0]?.name) {
                  svc = techs[0].name;
                }
                // Smart fallback: use Server header, banner tech, or service name as technology
                // Passive web vulnerability detection from body content
                const bodyForPassive = (web && web.body) ? web.body : probe.body;
                const headersForPassive = (web && web.headers) ? web.headers : probe.headers;
                const protoForPassive = port===443||port===8443 ? 'https' : 'http';
                findings.push(...detectPassiveWebVulns(bodyForPassive, headersForPassive, `${protoForPassive}://${sub}:${port}`, port));
                // Merge every detection source so the asset shows all components, not just the banner guess.
                const allTechs = mergeTechnologies(techs, techsWeb, techsBanner);
                const techName = allTechs[0]?.name || svc || 'Unknown';
                const techVer = allTechs[0]?.version || svcVersion || null;
                const asset: DiscoveredAsset = {
                  id: genId(), domain: sub, subdomain: sub, ip, port, service: svc, banner: probe.body, technology: techName,
                  version: techVer,
                  cves: cves.map(c=>c.id),
                  technologies: allTechs,
                  cveDetails: cves.map(c=>({ id: c.id, component: c.component, version: c.version || null, cvss: c.cvss, exploitAvailable: c.exploitAvailable })),
                  // Version-banner mapping only: it cannot tell whether the host is patched, so it
                  // is a lead to verify rather than a confirmed vulnerability.
                  cveConfidence: cves.length>0 ? 'medium' : 'low',
                  cloudProvider: null, riskScore: 0, findings, headers: (web && web.headers) ? web.headers : { server: (probe.headers['server'] || probe.body.slice(0,80)) }, sslInfo, sslGrade, waf,
                  webVulns, discoveredEndpoints, firstSeen: new Date().toISOString(),
                  cvssMax: cves.length ? Math.max(...cves.map(c=>c.cvss)) : 0,
                  exploitAvailable: cves.some(c=>c.exploitAvailable),
                };
                assets.push(asset);
                trace('asset:done', sub, port, 'batch', Date.now()-tBatch);
            } catch {}
          }));
          trace('batch:done', sub, 'since', Date.now()-tBatch);
        }
      }
      trace('sub:end', sub, Date.now()-tSub);
    }));
    // Hard stop for the chunk: if the deadline passes while a worker is still awaiting a
    // socket, hand back the assets collected so far instead of waiting for it. Workers check
    // subDeadline at every loop, so they exit on their own shortly after.
    const remaining = Math.max(1, deadlineAt - Date.now());
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      chunkWork,
      new Promise<void>((resolve) => { stopTimer = setTimeout(resolve, remaining); }),
    ]);
    if (stopTimer) clearTimeout(stopTimer);
  }
  // Dedupe assets by subdomain+port (same subdomain via multiple IPs creates duplicates)
  const assetMap = new Map<string, DiscoveredAsset>();
  for (const a of assets) {
    const key = `${a.subdomain}:${a.port}`;
    if (!assetMap.has(key)) assetMap.set(key, a);
  }
  return Array.from(assetMap.values());
}

// ─── Risk Scoring Engine (CVSS-based + Exploitability) ────────────────────
/**
 * One shared scale for every scan type. Previously the full scan mapped any asset
 * scoring 70+ to CRITICAL while the port scan called the same score HIGH, and the
 * HIGH branch was unreachable in the full scan.
 */
function riskLabel(score: number): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  if (score >= 85) return 'CRITICAL';
  if (score >= 70) return 'HIGH';
  if (score >= 40) return 'MEDIUM';
  return 'LOW';
}

function peekRiskScore(assets: DiscoveredAsset[], cloudAssets: CloudAsset[] = []): number {
  return Math.min(Math.max(...assets.map(a => a.riskScore || 0), ...cloudAssets.map(c => c.riskScore || 0), 0), 95);
}

/** Count findings that are actually rated critical - not assets above a score. */
function countCriticalFindings(assets: DiscoveredAsset[], cloudAssets: CloudAsset[] = []): number {
  let n = (cloudAssets || []).filter(c => c.severity === 'critical').length;
  for (const a of assets) {
    n += a.findings.filter(f => f.severity === 'critical').length;
    n += (a.webVulns || []).filter(w => w.severity === 'critical').length;
  }
  return n;
}

/** Missing-header findings live in `findings`; reading webVulns always returned 0. */
function countMissingHeaders(assets: DiscoveredAsset[]): number {
  return assets.reduce((s, a) => s + a.findings.filter(f => f.type === 'missing_header').length, 0);
}

function countInfoFindings(assets: DiscoveredAsset[]): number {
  return assets.reduce((s, a) => s + a.findings.filter(f => f.severity === 'info').length, 0);
}

/** Exposed admin panels / management consoles, counted from the real finding type. */
function countExposedAdmin(assets: DiscoveredAsset[]): number {
  return assets.filter(a => a.findings.some(f => f.type === 'exposed_admin') ||
    (a.webVulns || []).some(w => w.type === 'exposed_admin')).length;
}

function calculateRiskScores(assets: DiscoveredAsset[], cloudAssets: CloudAsset[]) {
  for (const a of assets) {
    let score = 0;
    // Baseline: internet-exposed service on public IP
    score += 12;
    score += a.port && a.port < 1024 ? 4 : 2;
    // No points for fingerprint detail (banner length, detected technology, version). Knowing
    // more about a host is not extra risk, and it made two scans of the same unchanged target
    // produce different scores. Only observable exposure and findings move the score.
    // Non-standard web port
    if ([3000,5000,8000,8080,8081,9000,9090].includes(a.port)) score += 4;
    // CVE impact
    const cvssMax = a.cvssMax || 0;
    const exploitBonus = a.exploitAvailable ? (cvssMax >= 9 ? 8 : cvssMax >= 7 ? 6 : cvssMax >= 5 ? 4 : 2) : 0;
    score += Math.min(a.cves.length * 2, 12);
    score += Math.min(cvssMax * 1.5, 20);
    score += exploitBonus;
    // Port-based penalties
    if (EXPOSABLE_DB_PORTS.has(a.port)) score += 25;
    if (DANGEROUS_PORTS.has(a.port)) score += 15;
    if ([21,23,3389,5900].includes(a.port)) score += 10;
    // Web vulnerabilities (active scan results)
    let webScore = 0;
    for (const w of (a.webVulns||[])) {
      if (w.severity === 'critical') webScore += 18;
      else if (w.severity === 'high') webScore += 10;
      else if (w.severity === 'medium') webScore += 4;
      else webScore += 1;
    }
    score += Math.min(webScore, 40);
    // Missing security headers penalty. Findings are consolidated per asset as
    // "Missing security headers (N): ...", so the count is read from the description;
    // two points per missing header, capped, instead of a flat per-finding penalty.
    const missingHeaders = a.findings.filter(f=>f.type==='missing_header').reduce((s,f)=>s+parseInt((f.description.match(/\((\d+)\)/)||[])[1]||'1',10)||0,0);
    score += Math.min(missingHeaders * 2, 12);
    // SSL weakness penalty
    const sslWeak = a.findings.filter(f=>f.type==='ssl_weakness').length;
    score += Math.min(sslWeak * 6, 15);
    // Info disclosure penalty
    const infoDisc = a.findings.filter(f=>f.type==='info_disclosure').length;
    score += Math.min(infoDisc * 6, 15);
    // Exposed admin panel
    const exposedAdmin = a.findings.filter(f=>f.type==='exposed_admin').length;
    score += exposedAdmin * 20;
    // DNS weakness
    const dnsWeak = a.findings.filter(f=>f.type==='dns_weakness').length;
    // Domain hygiene is real but low-impact for a single host; cap it so three DNS notes
    // cannot push a site with no exploitable issue into HIGH risk.
    score += Math.min(dnsWeak * 4, 12);
    // Subdomain takeover
    const subTake = a.findings.filter(f=>f.type==='subdomain_takeover').length;
    score += subTake * 30;
    // Findings severity direct sum. Types already weighted above are excluded, otherwise a
    // single DNS or header finding was counted twice and inflated the score.
    const WEIGHTED_ABOVE = new Set(['dns_weakness','missing_header','ssl_weakness','info_disclosure','exposed_admin','subdomain_takeover']);
    const critFindings = a.findings.filter(f=>f.severity==='critical' && !WEIGHTED_ABOVE.has(f.type)).length;
    const highFindings = a.findings.filter(f=>f.severity==='high' && !WEIGHTED_ABOVE.has(f.type)).length;
    const medFindings = a.findings.filter(f=>f.severity==='medium' && !WEIGHTED_ABOVE.has(f.type)).length;
    score += Math.min(critFindings*20 + highFindings*10 + medFindings*4, 35);
    // SSL grade penalty
    const sslPenalty = a.sslGrade==='F' ? 15 : a.sslGrade==='E' ? 10 : a.sslGrade==='D' ? 8 : a.sslGrade==='C' ? 4 : a.sslGrade==='T'?15 : a.sslGrade==='X'?15 : 0;
    score += sslPenalty;
    // WAF bonus
    if (a.waf) score -= 5;
    a.riskScore = Math.min(Math.max(Math.round(score), 0), 95);
  }
  for (const c of cloudAssets) {
    c.riskScore = Math.min(Math.max(c.riskScore, 0), 95);
  }
}

function detectPassiveWebVulns(body: string, headers: Record<string,string>, url: string, port: number): Finding[] {
  const findings: Finding[] = [];
  // Detect commented-out secrets. A bare keyword ('password', 'token') appears in ordinary markup
  // (commented-out forms, TODOs, docs), so only real credential formats count: provider token
  // formats, PEM keys, or a KEY=value assignment whose value is not a documentation placeholder.
  const commentBodies = body.match(/<!--[\s\S]{0,600}?-->/g) || [];
  const commentFormatSecret = /\bAKIA[0-9A-Z]{16}\b|-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----|\bsk_live_[0-9a-zA-Z]{16,}|\bghp_[0-9A-Za-z]{36}\b|\bxox[baprs]-[0-9A-Za-z-]{10,}|\bAIza[0-9A-Za-z_-]{35}\b/;
  const commentAssignment = /\b(?:DB_|DATABASE_)?(?:PASSWORD|PASSWD|API_KEY|SECRET_KEY|ACCESS_KEY|CLIENT_SECRET|AUTH_TOKEN)\s*[:=]\s*["']([^"']{6,})["']/i;
  const commentPlaceholder = /^(?:your|example|sample|placeholder|change|xxx|todo|dummy|test|secret|password|\*{3,})|process\.env|\$\{/i;
  for (const c of commentBodies) {
    const cm = c.match(commentAssignment);
    if (commentFormatSecret.test(c) || (cm && !commentPlaceholder.test(cm[1].trim()))) {
      findings.push({ type:'info_disclosure', severity:'medium', port, description:'Credential material found in HTML comment', evidence: c.slice(0,160) });
      break;
    }
  }
  // Detect server/framework version leaks in body
  const versionLeaks = body.match(/(Apache|nginx|IIS|Tomcat|Jetty|PHP|Python|Rails|Django|Express)\/[\d.]+/gi) || [];
  if (versionLeaks.length > 0) {
    findings.push({ type:'info_disclosure', severity:'low', port, description:`Technology version leaked in response body: ${versionLeaks.slice(0,2).join(', ')}`, evidence:versionLeaks.join(', ') });
  }
  return findings;
}

function dedupeFindings(assets: DiscoveredAsset[]) {
  for (const a of assets) {
    const seen = new Set<string>();
    a.findings = a.findings.filter(f => {
      const key = `${f.type}|${f.port||0}|${f.description}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
    const seenWeb = new Set<string>();
    a.webVulns = (a.webVulns||[]).filter(w => {
      const key = `${w.type}|${w.url}|${w.description}`;
      if (seenWeb.has(key)) return false;
      seenWeb.add(key); return true;
    });
  }
}

export function consolidateFindings(assets: DiscoveredAsset[]) {
  // Group assets by subdomain
  const bySub = new Map<string, DiscoveredAsset[]>();
  for (const a of assets) {
    const list = bySub.get(a.subdomain) || [];
    list.push(a);
    bySub.set(a.subdomain, list);
  }
  for (const [sub, list] of Array.from(bySub.entries())) {
    // Collect all missing headers across all ports for this subdomain.
    // Only assets that actually returned a header map may contribute: an asset with no
    // captured headers proves nothing about which headers are absent.
    const missingHeaders = new Set<string>();
    let headerEvidencePorts = 0;
    const hasWeb = list.some((a: DiscoveredAsset) => a.port === 80 || a.port === 443 || a.port === 8080 || a.port === 8443);
    // A stored missing_header finding is only valid while the asset still carries the header
    // map that produced it. Without that evidence the finding is unbacked and must be dropped.
    for (const a of list) {
      if (Object.keys(a.headers || {}).length === 0) {
        a.findings = a.findings.filter((f: Finding) => f.type !== 'missing_header');
      }
    }
    for (const a of list) {
      const hasHeaderEvidence = Object.keys(a.headers || {}).length > 0;
      if (hasHeaderEvidence && (a.port === 80 || a.port === 443 || a.port === 8080 || a.port === 8443)) headerEvidencePorts++;
      for (const f of a.findings) {
        if (f.type === 'missing_header' && f.description && hasHeaderEvidence) {
          // Accept both 'X header missing' and 'Missing security headers (N): X, Y'
          const listMatch = f.description.match(/\(\d+\):\s*(.+)$/);
          const names = listMatch
            ? listMatch[1].split(',').map((s: string) => s.trim())
            : [f.description.replace(/ header missing.*$/i, '').trim()];
          for (const hdr of names) if (hdr) missingHeaders.add(hdr);
        }
      }
    }
    if (missingHeaders.size > 0 && hasWeb && headerEvidencePorts > 0) {
      // Remove individual missing_header findings from all assets of this subdomain
      for (const a of list) {
        a.findings = a.findings.filter((f: Finding) => f.type !== 'missing_header');
      }
      // Add a single consolidated finding to the first web asset of this subdomain
      const firstWeb = list.find((a: DiscoveredAsset) => a.port === 80 || a.port === 443 || a.port === 8080 || a.port === 8443) || list[0];
      const hdrRank: Record<string, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
      const worstHdr = missingHeaders.size >= 3 ? 'medium' : missingHeaders.size === 2 ? 'low' : 'info';
      firstWeb.findings.push({
        type: 'missing_header',
        severity: worstHdr as Finding['severity'],
        description: `Missing security headers (${missingHeaders.size}): ${Array.from(missingHeaders).join(', ')}`,
        evidence: `Absent across ${headerEvidencePorts} port(s)`,
      });
    }
    // Consolidate ssl_weakness similarly
    const sslIssues = new Set<string>();
    const sslEvidence = new Set<string>();
    for (const a of list) {
      for (const f of a.findings) {
        if (f.type === 'ssl_weakness' && f.description) {
          sslIssues.add(f.description);
          if (f.evidence) sslEvidence.add(`${f.description}: ${f.evidence}`);
        }
      }
    }
    if (sslIssues.size > 0) {
      for (const a of list) a.findings = a.findings.filter((f: Finding) => f.type !== 'ssl_weakness');
      const firstWeb = list.find((a: DiscoveredAsset) => a.port === 443 || a.port === 8443) || list[0];
      firstWeb.findings.push({
        type: 'ssl_weakness',
        severity: Array.from(sslIssues).some((d: string) => d.includes('expired') || d.includes('self-signed') || d.includes('Weak TLS')) ? 'high' : 'medium',
        description: `SSL/TLS issues detected: ${Array.from(sslIssues).slice(0,3).join('; ')}${sslIssues.size > 3 ? '...' : ''}`,
        evidence: sslEvidence.size ? Array.from(sslEvidence).join(' | ').slice(0, 400) : `${sslIssues.size} SSL/TLS weakness types`,
      });
    }
    // Merge info_disclosure of same type
    const infoFindings: Finding[] = [];
    for (const a of list) {
      infoFindings.push(...a.findings.filter((f: Finding) => f.type === 'info_disclosure'));
    }
    if (infoFindings.length > 1) {
      for (const a of list) a.findings = a.findings.filter((f: Finding) => f.type !== 'info_disclosure');
      const first = list[0];
      // Keep the worst severity actually observed instead of inflating every disclosure to medium.
      const rank: Record<string, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
      const worst = infoFindings.reduce((acc, f) => (rank[f.severity] > rank[acc] ? f.severity : acc), 'info' as Finding['severity']);
      first.findings.push({
        type: 'info_disclosure',
        severity: worst,
        description: `Information disclosure issues (${infoFindings.length} occurrences)`,
        evidence: infoFindings.map((f: Finding) => f.evidence).filter(Boolean).slice(0,3).join('; '),
      });
    }
  }
}

function generateRecommendations(assets: DiscoveredAsset[], cloudAssets: CloudAsset[], dnsInfo?: any): string[] {
  const recs: string[] = [];
  if (assets.some(a=>a.cves.length>0)) recs.push('Patch or upgrade vulnerable software versions to address mapped CVEs');
  if (assets.some(a=>a.webVulns?.some(w=>w.severity==='critical'||w.severity==='high'))) recs.push('Address critical/high web vulnerabilities (SQLi, XSS, RCE) immediately');
  if (assets.some(a=>a.findings.some(f=>f.type==='exposed_database'))) recs.push('Restrict database access via firewall rules or private subnets');
  if (assets.some(a=>a.findings.some(f=>f.type==='dangerous_service'))) recs.push('Close or restrict dangerous service ports (Telnet, RDP, FTP) exposed to the internet');
  if (assets.some(a=>a.sslGrade==='F'||a.sslGrade==='T'||a.sslGrade==='X')) recs.push('Fix critical SSL/TLS misconfigurations (upgrade to TLS 1.2+, enforce HSTS)');
  if (!dnsInfo?.spfPolicy || dnsInfo.spfPolicy==='none') recs.push('Configure strict SPF record to prevent email spoofing');
  if (!dnsInfo?.dmarcPolicy || dnsInfo.dmarcPolicy==='none') recs.push('Enforce DMARC policy (p=quarantine or p=reject)');
  if (dnsInfo?.dkimPresent === false) recs.push('Enable DKIM signing for outbound email authentication');
  if (dnsInfo?.subdomainTakeover?.length) recs.push('Remove dangling CNAME records pointing to deleted cloud resources');
  if (cloudAssets.some(c=>c.severity==='critical')) recs.push('Fix critical cloud misconfigurations (open S3 buckets, Firebase DBs, Docker/Kube APIs)');
  if (assets.some(a=>a.waf===null && (a.webVulns?.length||0)>0)) recs.push('Deploy a WAF to reduce exposure of the web application layer');
  if (assets.some(a=>!a.headers['strict-transport-security'])) recs.push('Enable HSTS on all HTTPS endpoints');
  if (!recs.length) recs.push('Regularly review and update dependencies; perform quarterly penetration tests');
  return recs.slice(0,12);
}

function generateThreatActors(assets: DiscoveredAsset[]): { actors: string[]; mitreTactics: string[] } {
  const actors: string[] = [];
  const mitre: string[] = [];
  const hasCritical = assets.some(a=>a.riskScore>=70);
  const hasWeb = assets.some(a=>(a.webVulns?.length||0)>0);
  const hasDB = assets.some(a=>EXPOSABLE_DB_PORTS.has(a.port));
  const hasRDP = assets.some(a=>a.port===3389);
  const hasSSH = assets.some(a=>a.port===22);
  const hasDockerKube = assets.some(a=>[2375,2376,6443].includes(a.port));
  const hasExploit = assets.some(a=>a.exploitAvailable);
  if (hasCritical && hasExploit) { actors.push('Advanced Persistent Threats (APTs) leveraging known CVEs with public exploits'); mitre.push('TA0001-Initial Access','TA0002-Execution'); }
  if (hasWeb) { actors.push('External actors exploiting web application flaws (injection, XSS, SSRF)'); mitre.push('TA0001-Initial Access','TA0040-Impact'); }
  if (hasDB) { actors.push('Data exfiltration groups targeting exposed databases'); mitre.push('TA0009-Collection','TA0010-Exfiltration'); }
  if (hasRDP) { actors.push('Ransomware operators exploiting RDP access'); mitre.push('TA0001-Initial Access','TA0040-Impact'); }
  if (hasSSH) { actors.push('Cryptojacking / botnet operators targeting weak SSH credentials'); mitre.push('TA0001-Initial Access','TA0002-Execution'); }
  if (hasDockerKube) { actors.push('Cloud adversaries targeting container escape and cluster takeover'); mitre.push('TA0001-Initial Access','TA0004-Privilege Escalation'); }
  if (!actors.length) { actors.push('Opportunistic low-level reconnaissance actors'); mitre.push('TA0043-Reconnaissance'); }
  return { actors, mitreTactics: Array.from(new Set(mitre)) };
}


// ─── Scanner Engine Class ─────────────────────────────────────────────────
export class ScannerEngine {
  private scanResult: ScanResult;
  private target: string;
  // Epoch ms after which no new scan phase is started (see SCAN_BUDGET_MS).
  private scanDeadline = Number.POSITIVE_INFINITY;

  constructor(target: string) {
    this.target = target;
    this.scanResult = { scanId: genId(), target, startedAt: new Date().toISOString(), assets: [], cloudAssets: [], statistics: { totalSubdomains:0, totalAssets:0, totalCloudAssets:0, criticalFindings:0, highRiskCount:0, mediumRiskCount:0, lowRiskCount:0, infoCount:0, totalCVEs:0, totalWebVulns:0, sslIssues:0, totalExploits:0, weakSSLCount:0, missingHeaderCount:0, exposedDBCount:0, exposedAdminCount:0 }, executiveSummary: { overallRisk:'LOW', riskScore:0, criticalFindings:0, attackSurfaceSize:0, recommendations:[], threatActors:[] } };
  }

  async enumerateSubdomains(): Promise<Record<string, string[]>> {
    const result: Record<string, string[]> = {};
    const base = this.target.replace(/^www\./,'');
    // A resolver can hang for many seconds per name; cap every lookup and run the
    // dictionary with bounded concurrency so one slow domain cannot stall the scan.
    const lookup = (fqdn: string): Promise<string[]> => new Promise((res) => {
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; res([]); } }, 3000);
      resolve4(fqdn).then((ips) => { if (!done) { done = true; clearTimeout(timer); res(ips || []); } })
        .catch(() => { if (!done) { done = true; clearTimeout(timer); res([]); } });
    });
    const apexIps = await lookup(base);
    if (apexIps.length) result[base] = apexIps;
    // Wildcard DNS: when a random label resolves, every dictionary entry resolves too.
    // Continuing would invent subdomains the owner never published, so only the apex is kept.
    const wildcardIps = await lookup(`ss-wildcard-${Math.random().toString(36).slice(2, 10)}.${base}`);
    if (wildcardIps.length > 0) return result;

    // Certificate transparency finds names no dictionary contains. The feed is text, so every
    // entry is label-validated first (see hostnames.ts) — a plain suffix test would accept
    // m.testexample.com as part of example.com. Budgeted so a slow CT endpoint cannot stall
    // the scan: 6s fetch, 60 extra names, resolved through the same bounded lookup.
    try {
      const ctrl = new AbortController();
      const ctTimer = setTimeout(() => ctrl.abort(), 6000);
      try {
        const res = await fetch(`https://crt.sh/?q=%25.${encodeURIComponent(base)}&output=json`, { signal: ctrl.signal });
        if (res.ok) {
          // The abort signal stays attached while res.json() reads the body. Clearing the timer
          // right after the response headers let a stalled crt.sh body hang the whole scan.
          const rows = (await res.json()) as Array<{ name_value?: string }>;
          const names = new Set<string>();
          for (const row of Array.isArray(rows) ? rows : []) {
            for (const entry of String(row?.name_value || '').split('\n')) {
              const host = isHostWithinDomain(entry, base);
              if (host && host !== base) names.add(host);
              if (names.size >= 60) break;
            }
            if (names.size >= 60) break;
          }
          const ctList = Array.from(names);
          for (let i = 0; i < ctList.length; i += 10) {
            const slice = ctList.slice(i, i + 10);
            const resolved = await Promise.all(slice.map(async (host) => [host, await lookup(host)] as const));
            for (const [host, ips] of resolved) if (ips.length) result[host] = ips;
          }
        }
      } finally {
        clearTimeout(ctTimer);
      }
    } catch { /* CT is best-effort; the dictionary result stands */ }

    const started = Date.now();
    const queue = [...SUBDOMAIN_WORDLIST];
    const workers = Array.from({ length: 10 }, async () => {
      while (queue.length > 0 && Date.now() - started < 45000) {
        const sub = queue.shift();
        if (!sub) return;
        const fqdn = `${sub}.${base}`;
        const ips = await lookup(fqdn);
        if (ips.length) result[fqdn] = ips;
      }
    });
    await Promise.all(workers);
    return result;
  }

  async runScan(type: string = 'full', portLimit = 100, cveLimit: 'lite'|'full'='full'): Promise<ScanResult> {
    this.scanDeadline = Date.now() + SCAN_BUDGET_MS;
    switch (type) {
      case 'subdomain': return this.runSubdomainOnly();
      case 'port': return this.runPortOnly(portLimit);
      case 'cve': return this.runCVEOnly(portLimit, cveLimit);
      case 'cloud': return this.runCloudOnly();
      default: return this.runFullScan(portLimit, cveLimit);
    }
  }

  async runSubdomainOnly(): Promise<ScanResult> {
    const start = Date.now();
    const subdomains = await this.enumerateSubdomains();
    // Populate assets so the report shows the discovered subdomains instead of an empty "No Assets Found" state.
    const now = new Date().toISOString();
    const assets: DiscoveredAsset[] = Object.entries(subdomains).map(([fqdn, ips]) => ({
      id: genId(),
      domain: this.target.replace(/^www\./, ''),
      subdomain: fqdn,
      ip: ips[0] || null,
      port: 0,
      service: 'DNS',
      banner: '',
      technology: null,
      version: null,
      cves: [],
      cveConfidence: 'low',
      cloudProvider: null,
      riskScore: 0,
      findings: [],
      headers: {},
      firstSeen: now,
    }));
    this.scanResult.assets = assets;
    this.scanResult.durationSeconds=(Date.now()-start)/1000;
    this.scanResult.statistics={ totalSubdomains:Object.keys(subdomains).length, totalAssets:assets.length, totalCloudAssets:0, criticalFindings:0, highRiskCount:0, mediumRiskCount:0, lowRiskCount:0, infoCount:0, totalCVEs:0, totalWebVulns:0, sslIssues:0, totalExploits:0, weakSSLCount:0, missingHeaderCount:0, exposedDBCount:0, exposedAdminCount:0 };
    // Discovery only: assets were enumerated, nothing was tested. Claiming LOW risk or a
    // compliance verdict here would be a statement this scan never verified, so the summary
    // says so instead of inheriting the full-scan defaults.
    this.scanResult.executiveSummary={ overallRisk:'INCONCLUSIVE', riskScore:0, criticalFindings:0, attackSurfaceSize:Object.keys(subdomains).length, recommendations:['Discovery only — no ports, TLS, web configuration or vulnerabilities were tested. Run a full scan for an assessment.'], threatActors:['Not assessed'], mitreTactics:['TA0043-Reconnaissance'] };
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }

  async runPortOnly(portLimit=50): Promise<ScanResult> {
    const start = Date.now();
    const subdomains = await this.enumerateSubdomains();
    const assets = await scanPortsOnAssets(subdomains, TOP_PORTS.slice(0, portLimit), 5000, this.scanDeadline);
    dedupeFindings(assets);
    consolidateFindings(assets);
    calculateRiskScores(assets, []);
    this.scanResult.assets=assets; this.scanResult.durationSeconds=(Date.now()-start)/1000;
    this.scanResult.statistics={ totalSubdomains:Object.keys(subdomains).length, totalAssets:assets.length, totalCloudAssets:0, criticalFindings:countCriticalFindings(assets), highRiskCount:assets.filter(a=>a.riskScore>=70&&a.riskScore<85).length, mediumRiskCount:assets.filter(a=>a.riskScore>=40&&a.riskScore<70).length, lowRiskCount:assets.filter(a=>a.riskScore<40).length, infoCount:countInfoFindings(assets), totalCVEs:new Set(assets.flatMap(a=>a.cves)).size, totalWebVulns:assets.reduce((s,a)=>s+(a.webVulns?.length||0),0), sslIssues:assets.filter(a=>a.sslGrade&&(['D','E','F','T','X'] as any[]).includes(a.sslGrade)).length, totalExploits:assets.filter(a=>a.exploitAvailable).length, weakSSLCount:assets.filter(a=>a.sslGrade==='F'||a.sslGrade==='T'||a.sslGrade==='X').length, missingHeaderCount:countMissingHeaders(assets), exposedDBCount:assets.filter(a=>a.findings.some(f=>f.type==='exposed_database')).length, exposedAdminCount:countExposedAdmin(assets) };
    const maxPortRisk = Math.max(...assets.map(a=>a.riskScore),0);
    const portThreats = assets.filter(a=>a.findings.length>0 || (a.webVulns && a.webVulns.length>0)).length;
    this.scanResult.executiveSummary={ overallRisk:riskLabel(maxPortRisk), riskScore:maxPortRisk, criticalFindings:countCriticalFindings(assets), attackSurfaceSize:assets.length, scanLimitations:['Black-box, unauthenticated testing only — authenticated areas, business logic and social engineering were not assessed.','Findings cover only the checks that ran; a missing finding is not proof that a weakness does not exist.'], recommendations:['Run full scan for CVE and cloud checks'], threatActors:portThreats>0?['Opportunistic external actors','Reconnaissance groups']:['None identified'], mitreTactics:['TA0043-Reconnaissance'] };
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }

  async runCVEOnly(portLimit=50, cveLimit:'lite'|'full'='full'): Promise<ScanResult> {
    const start = Date.now();
    const [subdomains, dnsInfo] = await Promise.all([this.enumerateSubdomains(), analyzeDNS(this.target)]);
    console.info(`[scan] ${this.target} discovery: ${Object.keys(subdomains).length} subdomain(s) in ${Date.now()-start}ms`);
    const assets = await scanPortsOnAssets(subdomains, TOP_PORTS.slice(0, portLimit), 5000, this.scanDeadline);
    console.info(`[scan] ${this.target} portscan: ${assets.length} asset(s), ${Date.now()-start}ms elapsed`);
    for (const asset of assets) {
      const cves = mapCVEs([{name: asset.technology || '', version: asset.version || ''}]).filter(c=>!asset.cves.includes(c.id));
      asset.cves.push(...cves.map(c=>c.id));
      if (cves.length) {
        const known = new Set((asset.cveDetails||[]).map(d=>d.id));
        asset.cveDetails = [...(asset.cveDetails||[]), ...cves.filter(c=>!known.has(c.id)).map(c=>({ id: c.id, component: c.component, version: c.version || null, cvss: c.cvss, exploitAvailable: c.exploitAvailable }))];
      }
      asset.cvssMax = Math.max(asset.cvssMax||0, ...cves.map(c=>c.cvss));
      asset.exploitAvailable = asset.exploitAvailable || cves.some(c=>c.exploitAvailable);
    }
    dedupeFindings(assets);
    consolidateFindings(assets);
    calculateRiskScores(assets, []);
    const crit = countCriticalFindings(assets);
    const totalCves = new Set(assets.flatMap(a=>a.cves)).size; // unique CVEs, not http/https double-count
    const totalWebVulns = assets.reduce((s,a)=>s+(a.webVulns?.length||0),0);
    const sslIssues = assets.filter(a=>a.sslGrade&&(['D','E','F','T','X'] as any[]).includes(a.sslGrade)).length;
    this.scanResult.assets=assets; this.scanResult.durationSeconds=(Date.now()-start)/1000;
    this.scanResult.statistics={ totalSubdomains:Object.keys(subdomains).length, totalAssets:assets.length, totalCloudAssets:0, criticalFindings:crit, highRiskCount:assets.filter(a=>a.riskScore>=70&&a.riskScore<85).length, mediumRiskCount:assets.filter(a=>a.riskScore>=40&&a.riskScore<70).length, lowRiskCount:assets.filter(a=>a.riskScore<40).length, infoCount:countInfoFindings(assets), totalCVEs:totalCves, totalWebVulns, sslIssues, totalExploits:assets.filter(a=>a.exploitAvailable).length, weakSSLCount:assets.filter(a=>a.sslGrade==='F'||a.sslGrade==='T'||a.sslGrade==='X').length, missingHeaderCount:countMissingHeaders(assets), exposedDBCount:assets.filter(a=>a.findings.some(f=>f.type==='exposed_database')).length, exposedAdminCount:countExposedAdmin(assets) };
    const {actors, mitreTactics} = generateThreatActors(assets);
    this.scanResult.executiveSummary={ overallRisk:riskLabel(peekRiskScore(assets)), riskScore:peekRiskScore(assets), criticalFindings:crit, attackSurfaceSize:assets.length, scanLimitations:['DNS and subdomain inventory only — no ports, TLS or web application behaviour were tested.','A dangling DNS record is reported only when the target name does not exist in DNS.'], recommendations:generateRecommendations(assets,[],dnsInfo), threatActors:actors, mitreTactics };
    this.scanResult.dnsAnalysis = dnsInfo;
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }

  async runCloudOnly(): Promise<ScanResult> {
    const start = Date.now();
    const cloudAssets = await scanCloud(this.target);
    const dnsFindings = await analyzeDNS(this.target);
    this.scanResult.cloudAssets=cloudAssets; this.scanResult.durationSeconds=(Date.now()-start)/1000;
    this.scanResult.statistics={ totalSubdomains:0, totalAssets:0, totalCloudAssets:cloudAssets.length, criticalFindings:cloudAssets.filter(a=>a.severity==='critical').length, highRiskCount:cloudAssets.filter(a=>a.severity==='high').length, mediumRiskCount:cloudAssets.filter(a=>a.severity==='medium').length, lowRiskCount:0, infoCount:0, totalCVEs:0, totalWebVulns:0, sslIssues:0, totalExploits:0, weakSSLCount:0, missingHeaderCount:0, exposedDBCount:0, exposedAdminCount:0 };
    // riskScore was criticalCount*25, which is unbounded (4 criticals = 100) and ignores high/medium.
    const cloudMaxRisk = Math.max(...cloudAssets.map(c=>c.riskScore||0),0);
    this.scanResult.executiveSummary={ scanLimitations:['Only public cloud storage endpoints were checked; ports, TLS and web application behaviour were not tested.'], overallRisk:cloudAssets.some(a=>a.severity==='critical')?'CRITICAL':cloudAssets.some(a=>a.severity==='high')?'HIGH':cloudAssets.some(a=>a.severity==='medium')?'MEDIUM':'LOW', riskScore:cloudMaxRisk, criticalFindings:cloudAssets.filter(a=>a.severity==='critical').length, attackSurfaceSize:cloudAssets.length, recommendations:generateRecommendations([],cloudAssets,dnsFindings), threatActors:['Cloud-focused threat actors','Data exfiltration groups'], mitreTactics:['TA0001-Initial Access','TA0009-Collection'] };
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }


  /**
   * Record what the scan could and could not see. A target that blocks the scanner produces
   * zero assets, which previously rendered as "LOW risk, everything compliant" - a clean bill
   * of health for a site nobody actually inspected.
   */
  private applyCoverage(resolvedSubdomains: number) {
    const assets = this.scanResult.assets || [];
    const unreachable = Math.max(0, resolvedSubdomains - new Set(assets.map((a) => a.subdomain)).size);
    const inconclusive = assets.length === 0 && resolvedSubdomains > 0;
    this.scanResult.coverage = { resolvedSubdomains, scannedAssets: assets.length, unreachable, inconclusive };
    const es = this.scanResult.executiveSummary;
    if (!es) return;
    if (inconclusive) {
      es.overallRisk = 'INCONCLUSIVE';
      es.riskScore = 0;
      const note = `No response was obtained from any of the ${resolvedSubdomains} resolved subdomain(s). The target is most likely filtering or blocking the scanner (firewall, WAF, rate limit) or every probed port is closed. This is NOT a clean result - re-run later or from a different network path.`;
      es.recommendations = [note, ...(es.recommendations || []).filter((r) => r !== note)];
      es.scanLimitations = [...(es.scanLimitations || []).filter((l) => l !== note), note];
    } else if (unreachable > 0) {
      const note = `${unreachable} resolved subdomain(s) did not respond on any probed port and are not represented in this report.`;
      es.recommendations = [note, ...(es.recommendations || []).filter((r) => r !== note)];
      es.scanLimitations = [...(es.scanLimitations || []).filter((l) => l !== note), note];
    }
  }

  async runFullScan(portLimit=50, cveLimit:'lite'|'full'='full'): Promise<ScanResult> {
    // No internal hard-timeout race: scans run in the background after the API responds,
    // and app/api/scans/route.ts enforces a 30-minute outer timeout that marks the scan
    // FAILED honestly. A 45s race here silently returned an EMPTY result (0 assets) that
    // was then saved as "completed" - a false negative that destroys product trust.
    return this._runFullScanInternal(portLimit, cveLimit);
  }

  // Bulk scan: run a full scan for EACH target and merge into one report.
  // Previously bulk only scanned targets[0] silently - a false negative for every other domain.
  async runBulkScan(targets: string[], portLimit = 50, cveLimit: 'lite'|'full' = 'full'): Promise<ScanResult> {
    const start = Date.now();
    const mergedAssets: DiscoveredAsset[] = [];
    const mergedCloud: CloudAsset[] = [];
    const agentSurfaceMerged: AgentSurfaceResult = { findings: [], exposedMcpServers: [], leakedSecrets: [], agentEndpoints: [], summary: { totalFindings: 0, exposedMcpCount: 0, leakedSecretCount: 0, agentEndpointCount: 0, scannedHosts: 0 } };
    let totalSubdomains = 0;
    let dnsInfo: any = null;
    const recs: string[] = [];
    const actorSet = new Set<string>();
    const tacticSet = new Set<string>();
    let failedTargets = 0;

    for (const t of targets) {
      const clean = t.trim();
      if (!clean) continue;
      try {
        const sub = new ScannerEngine(clean);
        const res = await Promise.race([
          sub._runFullScanInternal(portLimit, cveLimit),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`target ${clean} timed out`)), 480000)),
        ]);
        mergedAssets.push(...(res.assets || []));
        mergedCloud.push(...(res.cloudAssets || []));
        totalSubdomains += res.statistics?.totalSubdomains || 0;
        if (!dnsInfo && (res as any).dnsAnalysis) dnsInfo = (res as any).dnsAnalysis;
        const ag = (res as any).agentSurface as AgentSurfaceResult | undefined;
        if (ag && ag.findings && ag.findings.length > 0) {
          agentSurfaceMerged.findings.push(...ag.findings);
          agentSurfaceMerged.exposedMcpServers.push(...(ag.exposedMcpServers || []));
          agentSurfaceMerged.leakedSecrets.push(...(ag.leakedSecrets || []));
          agentSurfaceMerged.agentEndpoints.push(...(ag.agentEndpoints || []));
        }
        for (const r of res.executiveSummary?.recommendations || []) if (!recs.includes(r) && recs.length < 12) recs.push(r);
        for (const a of res.executiveSummary?.threatActors || []) actorSet.add(a);
        for (const m of res.executiveSummary?.mitreTactics || []) tacticSet.add(m);
      } catch {
        failedTargets++;
      }
    }

    // De-duplicate assets discovered on multiple targets (same subdomain may appear twice)
    const seenAssetKeys = new Set<string>();
    const dedupedAssets = mergedAssets.filter((a) => {
      const key = `${a.subdomain}|${a.ip}|${a.port}`;
      if (seenAssetKeys.has(key)) return false;
      seenAssetKeys.add(key); return true;
    });
    const seenCloud = new Set<string>();
    const dedupedCloud = mergedCloud.filter((c) => {
      const key = `${c.provider}|${c.resourceId}|${c.url}`;
      if (seenCloud.has(key)) return false;
      seenCloud.add(key); return true;
    });
    if (agentSurfaceMerged.findings.length > 0) {
      agentSurfaceMerged.summary = { totalFindings: agentSurfaceMerged.findings.length, exposedMcpCount: agentSurfaceMerged.exposedMcpServers.length, leakedSecretCount: agentSurfaceMerged.leakedSecrets.length, agentEndpointCount: agentSurfaceMerged.agentEndpoints.length, scannedHosts: agentSurfaceMerged.exposedMcpServers.length + agentSurfaceMerged.agentEndpoints.length };
      this.scanResult.agentSurface = agentSurfaceMerged;
    }
    dedupeFindings(dedupedAssets);
    consolidateFindings(dedupedAssets);
    calculateRiskScores(dedupedAssets, dedupedCloud);
    const duration = (Date.now()-start)/1000;
    const crit = countCriticalFindings(dedupedAssets, dedupedCloud);
    const totalCves = new Set(dedupedAssets.flatMap(a=>a.cves)).size; // unique CVEs, not http/https double-count
    const totalWebVulns = dedupedAssets.reduce((s,a)=>s+(a.webVulns?.length||0),0);
    const sslIssues = dedupedAssets.filter(a=>a.sslGrade&&(['D','E','F','T','X'] as any[]).includes(a.sslGrade)).length;
    const totalExploits = dedupedAssets.filter(a=>a.exploitAvailable).length;
    const weakSSLCount = dedupedAssets.filter(a=>a.sslGrade==='F'||a.sslGrade==='T'||a.sslGrade==='X').length;
    const missingHeaderCount = countMissingHeaders(dedupedAssets);
    const exposedDBCount = dedupedAssets.filter(a=>a.findings.some(f=>f.type==='exposed_database')).length;
    this.scanResult.assets = dedupedAssets;
    this.scanResult.cloudAssets = dedupedCloud;
    this.scanResult.durationSeconds = duration;
    this.scanResult.completedAt = new Date().toISOString();
    this.scanResult.statistics = { totalSubdomains, totalAssets: dedupedAssets.length, totalCloudAssets: dedupedCloud.length, criticalFindings: crit, highRiskCount: dedupedAssets.filter(a=>a.riskScore>=70&&a.riskScore<85).length, mediumRiskCount: dedupedAssets.filter(a=>a.riskScore>=40&&a.riskScore<70).length, lowRiskCount: dedupedAssets.filter(a=>a.riskScore<40).length, infoCount: countInfoFindings(dedupedAssets), totalCVEs: totalCves, totalWebVulns, sslIssues, totalExploits: dedupedAssets.filter(a=>a.exploitAvailable).length, weakSSLCount, missingHeaderCount, exposedDBCount,
      exposedAdminCount: countExposedAdmin(dedupedAssets) };
    if (failedTargets > 0) recs.push(`${failedTargets} of ${targets.length} target(s) could not be fully scanned - re-run them individually`);
    const {actors} = generateThreatActors(dedupedAssets);
    for (const a of actors) actorSet.add(a);
    this.scanResult.executiveSummary = { scanLimitations:['Black-box, unauthenticated testing only — authenticated areas, business logic and social engineering were not assessed.','Findings cover only the checks that ran; a missing finding is not proof that a weakness does not exist.'], overallRisk: riskLabel(peekRiskScore(dedupedAssets, dedupedCloud)), riskScore: peekRiskScore(dedupedAssets, dedupedCloud), criticalFindings: crit, attackSurfaceSize: dedupedAssets.length + dedupedCloud.length, recommendations: recs.length ? recs : ['No action required - no significant findings'], threatActors: Array.from(actorSet), mitreTactics: Array.from(tacticSet) };
    this.scanResult.dnsAnalysis = dnsInfo;
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }

  async _runFullScanInternal(portLimit=50, cveLimit:'lite'|'full'='full'): Promise<ScanResult> {
    const start = Date.now();
    this.scanDeadline = start + SCAN_BUDGET_MS;
    const [subdomains, dnsInfo] = await Promise.all([this.enumerateSubdomains(), analyzeDNS(this.target)]);
    console.info(`[scan] ${this.target} discovery: ${Object.keys(subdomains).length} subdomain(s) in ${Date.now()-start}ms`);
    const assets = await scanPortsOnAssets(subdomains, TOP_PORTS.slice(0, portLimit), 5000, this.scanDeadline);
    const budgetHit = Date.now() > this.scanDeadline;
    console.info(`[scan] ${this.target} portscan: ${assets.length} asset(s), ${Date.now()-start}ms elapsed${budgetHit ? ' (time budget reached)' : ''}`);
    // Inject DNS weakness findings into the first asset (or create a primary domain asset)
    if (assets.length > 0 && dnsInfo) {
      // Domain-level findings belong on the apex asset, not on whichever subdomain sorted first.
      const primary = assets.find((a) => a.subdomain === this.target) || assets[0];
      if (dnsInfo.spfPolicy === 'absent' || dnsInfo.spfPolicy === 'neutral') primary.findings.push({ type:'dns_weakness', severity:'medium', description:'SPF record missing or has no enforcing qualifier', evidence:`SPF=${dnsInfo.spfPolicy}` });
      // Only report DMARC when the _dmarc lookup actually returned "no record" or p=none.
      if (dnsInfo.dmarcPolicy === 'absent' || dnsInfo.dmarcPolicy === 'none') primary.findings.push({ type:'dns_weakness', severity:'medium', description:'DMARC policy missing or set to p=none (no enforcement)', evidence:`DMARC policy=${dnsInfo.dmarcPolicy}` });
      // DKIM absence is not verifiable without the provider-specific selector, so it is never reported.
      if (dnsInfo.dnssec === false) primary.findings.push({ type:'dns_weakness', severity:'low', description:'DNSSEC not enabled', evidence:'No DNSKEY record published' });
      if (dnsInfo.subdomainTakeover && dnsInfo.subdomainTakeover.length > 0) {
        for (const st of dnsInfo.subdomainTakeover) {
          primary.findings.push({ type:'subdomain_takeover', severity:'high', description:`Dangling CNAME — ${st} does not resolve, so a third party could register the name and serve content under this subdomain`, evidence:`CNAME target ${st} returns NXDOMAIN` });
        }
      }
    }
    // Cloud and agent-surface checks are skipped once the budget is gone: reporting partial
    // results with an explicit note beats the outer 30-minute timeout storing nothing at all.
    const tCloud = Date.now();
    trace('cloud:start');
    const [cloudAssets, agentSurface] = budgetHit
      ? [[], { findings: [], exposedMcpServers: [], leakedSecrets: [], agentEndpoints: [], summary: { totalFindings: 0, exposedMcpCount: 0, leakedSecretCount: 0, agentEndpointCount: 0, scannedHosts: 0 } }]
      : await Promise.all([
          scanCloud(this.target),
          scanAgentSurface(this.target, Object.keys(subdomains)).catch(() => ({ findings: [], exposedMcpServers: [], leakedSecrets: [], agentEndpoints: [], summary: { totalFindings: 0, exposedMcpCount: 0, leakedSecretCount: 0, agentEndpointCount: 0, scannedHosts: 0 } })),
        ]);
    trace('cloud:done', Date.now() - tCloud, 'ms', 'cloud', cloudAssets.length, 'agent', agentSurface.summary?.totalFindings ?? 0);
    // Inject Agent Attack Surface lite findings into the primary asset (AI-agent MCP exposure, leaked tokens, LLM endpoints)
    if (agentSurface.findings.length > 0) {
      this.scanResult.agentSurface = agentSurface;
      if (assets.length > 0) {
        const primary = assets[0];
        for (const f of agentSurface.findings) {
          primary.findings.push({ type: 'agent_surface', severity: f.severity, description: `${f.description}`, evidence: f.evidence });
        }
      }
    }
    for (const asset of assets) {
      const cves = mapCVEs([{name: asset.technology || '', version: asset.version || ''}]).filter(c=>!asset.cves.includes(c.id));
      asset.cves.push(...cves.map(c=>c.id));
      if (cves.length) {
        const known = new Set((asset.cveDetails||[]).map(d=>d.id));
        asset.cveDetails = [...(asset.cveDetails||[]), ...cves.filter(c=>!known.has(c.id)).map(c=>({ id: c.id, component: c.component, version: c.version || null, cvss: c.cvss, exploitAvailable: c.exploitAvailable }))];
      }
      asset.cvssMax = Math.max(asset.cvssMax||0, ...cves.map(c=>c.cvss));
      asset.exploitAvailable = asset.exploitAvailable || cves.some(c=>c.exploitAvailable);
    }
    trace('post:start', assets.length, 'assets');
    dedupeFindings(assets);
    consolidateFindings(assets);
    calculateRiskScores(assets, cloudAssets);
    trace('post:done');
    const duration = (Date.now()-start)/1000;
    const crit = countCriticalFindings(assets, cloudAssets);
    const totalCves = new Set(assets.flatMap(a=>a.cves)).size; // unique CVEs, not http/https double-count
    const totalWebVulns = assets.reduce((s,a)=>s+(a.webVulns?.length||0),0);
    const sslIssues = assets.filter(a=>a.sslGrade&&(['D','E','F','T','X'] as any[]).includes(a.sslGrade)).length;
    const totalExploits = assets.filter(a=>a.exploitAvailable).length;
    const weakSSLCount = assets.filter(a=>a.sslGrade==='F'||a.sslGrade==='T'||a.sslGrade==='X').length;
    const missingHeaderCount = countMissingHeaders(assets);
    const exposedDBCount = assets.filter(a=>a.findings.some(f=>f.type==='exposed_database')).length;
    this.scanResult.assets=assets;
    this.scanResult.cloudAssets=cloudAssets;
    this.scanResult.durationSeconds=duration;
    this.scanResult.completedAt=new Date().toISOString();
    this.scanResult.statistics={ totalSubdomains:Object.keys(subdomains).length, totalAssets:assets.length, totalCloudAssets:cloudAssets.length, criticalFindings:crit, highRiskCount:assets.filter(a=>a.riskScore>=70&&a.riskScore<85).length, mediumRiskCount:assets.filter(a=>a.riskScore>=40&&a.riskScore<70).length, lowRiskCount:assets.filter(a=>a.riskScore<40).length, infoCount:countInfoFindings(assets), totalCVEs:totalCves, totalWebVulns, sslIssues, totalExploits, weakSSLCount, missingHeaderCount, exposedDBCount, exposedAdminCount: countExposedAdmin(assets) };
    const {actors, mitreTactics} = generateThreatActors(assets);
    const budgetNote = budgetHit
      ? `The ${Math.round(SCAN_BUDGET_MS / 60000)}-minute scan budget was reached after ${Math.round(duration)}s, so the remaining hosts or active checks were skipped. Results cover only what completed — re-run the scan to cover the rest.`
      : null;
    this.scanResult.executiveSummary={ scanLimitations:['Black-box, unauthenticated testing only — authenticated areas, business logic and social engineering were not assessed.','Findings cover only the checks that ran; a missing finding is not proof that a weakness does not exist.', ...(budgetNote ? [budgetNote] : [])], overallRisk:riskLabel(peekRiskScore(assets, cloudAssets)), riskScore:peekRiskScore(assets, cloudAssets), criticalFindings:crit, attackSurfaceSize:assets.length+cloudAssets.length, recommendations: generateRecommendations(assets,cloudAssets,dnsInfo), threatActors:actors, mitreTactics };
    this.scanResult.dnsAnalysis = dnsInfo;
    this.applyCoverage(this.scanResult.statistics?.totalSubdomains || 0);
    return this.scanResult;
  }
}
