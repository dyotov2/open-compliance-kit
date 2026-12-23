import YAML from 'yaml';

/** Lets code import .yaml files as plain data, so no YAML parser reaches the browser. */
export const yaml = () => ({
  name: 'yaml-data',
  transform(code, id) {
    if (!id.split('?')[0].includes('/src/data/') || !id.split('?')[0].endsWith('.yaml')) return;
    return { code: `export default ${JSON.stringify(YAML.parse(code))}`, map: null };
  },
});
