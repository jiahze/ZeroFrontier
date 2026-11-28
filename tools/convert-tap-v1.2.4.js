const path = require('path');
const { convertWechatToTap } = require(path.join(__dirname, '..', 'extensions', 'taptap-minigame-tools', 'dist', 'converter-ts.js'));

const root = path.join(__dirname, '..');
convertWechatToTap({
    source: path.join(root, 'build', 'taptap-v1.2.4', 'wechatgame'),
    target: path.join(root, 'build', 'TapBuildV124'),
    useSubpackage: false,
    gameVersion: '1.2.4',
}).then(() => {
    console.log('TAP_CONVERT_DONE');
}).catch((err) => {
    console.error('TAP_CONVERT_FAILED', err);
    process.exit(1);
});
