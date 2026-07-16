module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './src',
            components: './components',
            services: './services',
            utils: './utils',
            theme: './theme',
            hooks: './hooks',
            types: './types',
          },
        },
      ],
      'react-native-worklets/plugin',
    ],
  };
};
