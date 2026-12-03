import { readFileSync } from 'node:fs';
import { chooseSubnet, linuxRoutes } from '../enrollment/select-subnet.mjs';
const networks=JSON.parse(readFileSync('/load-private/networks.json','utf8'));
const routes=linuxRoutes(readFileSync('/load-private/routes.txt','utf8'));
process.stdout.write(chooseSubnet([...networks.flatMap(n=>(n.IPAM.Config??[]).map(c=>c.Subnet)),...routes]));
