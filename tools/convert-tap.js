const path = require('path');
const { convertWechatToTap } = require(path.join(__dirname, '..', 'extensions', 'taptap-minigame-tools', 'dist', 'converter-ts.js'));

const root = path.join(__dirname, '..');
const source = path.join(root, 'build', 'taptap-wechat', 'wechatgame');
const target = path.join(root, 'build', 'TapBuild');

convertWechatToTap({
    source,
    target,
    useSubpackage: false,
    gameVersion: '1.0.0',
}).then(() => {
    console.log('TAP_CONVERT_DONE');
}).catch((err) => {
    console.error('TAP_CONVERT_FAILED', err);
    process.exit(1);
});
