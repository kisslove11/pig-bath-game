# 给小猪洗澡 🛁

一个可以在浏览器里玩的 3D 小游戏：帮一只滚了一身泥的猪猪洗香香。

## 玩法

1. **🧼 涂肥皂**（快捷键 `1`）— 按住小猪涂泡沫  
2. **🧽 搓泡泡**（快捷键 `2`）— 按住小猪拖动搓泥（有泡沫时更快）  
3. **🚿 冲干净**（快捷键 `3`）— 冲掉泡沫完成洗涤  

- **视角**：拖空白处旋转，滚轮缩放（按住小猪仍是搓洗）  
- **压力**：耐心值会下降，搓洗可回复；归零小猪会跳走  
- **结算**：按用时评 1–3 星  

## 本地运行

```bash
npm install
npm run dev
```

打开 `http://127.0.0.1:5188/`。

## 构建与部署

```bash
npm run build   # 产物在 dist/
npm run preview
```

推送到 `main` 分支后，GitHub Actions 会自动构建并发布到 GitHub Pages。

## 技术

- Three.js + Vite + TypeScript  
- 猪模型：[Poly by Google](https://poly.pizza/m/6XC3XssJIU_)（CC-BY），构建时自动下载  
- 音效：Web Audio 程序合成  
- 泥点 / 泡沫 / 粒子：程序化生成  

## 许可

游戏代码可自由使用。猪模型版权归 Poly by Google，遵循 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。
