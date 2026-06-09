const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = {
  target: 'electron-renderer',  // 👈 添加：指定为 Electron 渲染进程
  
  entry: './src/renderer/index.js',
  
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].[contenthash].js',  // 修改这里，使用 contenthash
    clean: true
  },
  
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['@babel/preset-env', '@babel/preset-react']
          }
        }
      },
      {
        test: /\.module\.css$/,
        use: [
          'style-loader',
          {
            loader: 'css-loader',
            options: {
              modules: {
                namedExport: false 
              }
            }
          }
        ]
      },
      {
        test: /\.css$/,
        exclude: /\.module\.css$/,
        use: ['style-loader', 'css-loader']
      },
      {
        test: /\.(png|jpe?g|gif|svg)$/i,
        type: 'asset/resource'
      }
    ]
  },
  
  plugins: [
    new HtmlWebpackPlugin({
      template: './src/index.html',
      filename: 'index.html',
      inject: 'body'
    })
  ],
  
  resolve: {
    extensions: ['.js', '.jsx'],
    
    // 👇 关键配置：强制使用同一个 React 实例
    alias: {
      'react': path.resolve(__dirname, './node_modules/react'),
      'react-dom': path.resolve(__dirname, './node_modules/react-dom'),
      'react-dom/client': path.resolve(__dirname, './node_modules/react-dom/client')
    },
    
    // 👇 确保正确解析模块
    fallback: {
      "path": false,
      "fs": false
    }
  },
  
  // 👇 可选：如果有 Electron 原生模块
  externals: {
    'electron': 'commonjs electron'
  },
  
  mode: 'development',
  devtool: 'source-map',
  
  // 👇 添加：优化配置
  optimization: {
    // 确保只有一个 React 运行时
    runtimeChunk: 'single',
    splitChunks: {
      cacheGroups: {
        vendor: {
          test: /[\\/]node_modules[\\/](react|react-dom|react-router-dom)[\\/]/,
          name: 'react-vendors',
          chunks: 'all',
          priority: 10
        }
      }
    }
  }
};
