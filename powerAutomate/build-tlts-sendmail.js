// Dựng gói import Power Automate: node powerAutomate/build-tlts-sendmail.js [link trang app]
const fs = require('fs');
const path = require('path');
const JSZip = require('../node_modules/jszip');

const NAME = 'TLTS_SendMail';
const LINK = process.argv[2] || 'https://LINK-TRANG-APP';
const FLOW = 'a6f0c1d2-5b7e-4c39-9f18-2d6e8b41c705';
const API = 'b7e1d2c3-6c8f-4d4a-8a29-3e7f9c52d816';
const CONN = 'c8f2e3d4-7d90-4e5b-9b3a-4f80ad63e927';

// ---- Chữ riêng của từng loại email ----
const CONTENT = {
  link: LINK,
  TaoDonHang: { subject: 'Đã tiếp nhận đơn hàng', heading: 'Đã tiếp nhận đơn hàng', intro: 'Cảm ơn Anh/Chị đã đăng ký mua tài sản thanh lý. Anh/Chị vui lòng thanh toán để hoàn tất đăng ký mua.', status: 'Chờ thanh toán', color: '#7b571f', b2: '#9b7b4b', b3: '#ddd5c9', b4: '#ddd5c9', boxLabel: 'Số tiền cần thanh toán', note: "Nội dung chuyển khoản: <strong>muathanhly @{triggerBody()?['order']?['orderCode']}</strong>", button: 'Xem đơn và thanh toán', products: 'Sản phẩm đã đặt' },
  XacNhanThanhToan: { subject: 'Xác nhận thanh toán đơn hàng', heading: 'Xác nhận thanh toán thành công', intro: 'Thanh toán cho đơn hàng của Anh/Chị đã được xác nhận. Đơn hàng hiện đang chờ bàn giao.', status: 'Chờ bàn giao', color: '#7b571f', b2: '#2e7d32', b3: '#9b7b4b', b4: '#ddd5c9', boxLabel: 'Số tiền đã thanh toán', note: 'Anh/Chị không cần chuyển khoản thêm.', button: 'Xem chi tiết đơn hàng', products: 'Sản phẩm chờ bàn giao' },
  XacNhanBanGiao: { subject: 'Hoàn tất bàn giao đơn hàng', heading: 'Hoàn tất bàn giao tài sản', intro: 'Tài sản trong đơn hàng của Anh/Chị đã được bàn giao. Cảm ơn Anh/Chị đã tham gia chương trình thanh lý tài sản.', status: 'Đã bàn giao', color: '#2e7d32', b2: '#2e7d32', b3: '#2e7d32', b4: '#2e7d32', boxLabel: 'Tổng giá trị đơn hàng', note: 'Nếu chưa nhận được tài sản, Anh/Chị vui lòng liên hệ Bộ phận Quản lý tài sản.', button: 'Xem chi tiết đơn hàng', products: 'Sản phẩm đã bàn giao' }
};

// ---- Khung HTML chung ----
const E = k => `@{outputs('Noi_dung_email')?[triggerBody()?['type']]?['${k}']}`;
const OC = "@{triggerBody()?['order']?['orderCode']}";
const TOT = "@{formatNumber(triggerBody()?['order']?['totalAmount'],'C0','vi-VN')}";
const T = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"';
const MU = '#74664f';
const L = t => `<div style="font-size:11px;line-height:18px;color:${MU};text-transform:uppercase;letter-spacing:0.6px;">${t}</div>`;
const bar = c => `<td width="25%" height="4" bgcolor="${c}" style="font-size:0;line-height:4px;">&nbsp;</td>`;
const lab = t => `<td style="padding-top:8px;color:${MU};">${t}</td>`;
const card = x => `<tr><td style="padding:0 28px 16px;">${T} bgcolor="#ffffff" style="border:1px solid #e9e2d8;border-top:3px solid #9b7b4b;">${x}</table></td></tr>`;

const HTML = [
  `${T} bgcolor="#ffffff" style="font-family:Arial,Helvetica,sans-serif;color:#111111;"><tr><td align="center">${T} bgcolor="#f6f3ef" style="max-width:680px;">`,
  `<tr><td bgcolor="#9b7b4b" style="padding:20px 28px 18px;"><img src="https://i.ibb.co/fVtJKkZF/masterise-group-logo.png" alt="Masterise Group" width="140" style="display:block;border:0;width:140px;height:auto;color:#ffffff;font-weight:bold;"><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;"><tr><td bgcolor="#f3eee7" style="padding:5px 14px;border-radius:20px;font-size:12px;font-weight:bold;letter-spacing:0.8px;color:#7b571f;">HỆ THỐNG THANH LÝ TÀI SẢN</td></tr></table><div style="font-size:22px;line-height:28px;font-weight:bold;color:#ffffff;padding-top:12px;">${E('heading')}</div></td></tr>`,
  `<tr><td style="padding:22px 28px 18px;font-size:14px;line-height:22px;">Kính gửi Anh/Chị <strong>@{triggerBody()?['buyerName']}</strong>,<br><br>${E('intro')}</td></tr>`,
  `<tr><td style="padding:0 28px 22px;">${T} style="font-size:13px;text-align:center;"><tr>${bar('#2e7d32')}${bar(E('b2'))}${bar(E('b3'))}${bar(E('b4'))}</tr><tr>${['Đăng ký', 'Thanh toán', 'Bàn giao', 'Hoàn tất'].map(lab).join('')}</tr></table></td></tr>`,
  card(`<tr><td style="padding:16px 20px 0;">${T}><tr><td width="50%" valign="top" style="padding-right:12px;">${L('Mã đơn hàng')}<div style="font-size:15px;line-height:22px;font-weight:bold;">${OC}</div></td><td width="50%" valign="top" style="padding-left:16px;border-left:1px solid #efe9df;">${L('Trạng thái')}<div style="font-size:15px;line-height:22px;font-weight:bold;color:${E('color')};">${E('status')}</div></td></tr></table></td></tr><tr><td style="padding:12px 20px 0;">${L('Thời gian đặt')}<div style="font-size:14px;line-height:22px;">@{triggerBody()?['order']?['orderDateTime']}</div></td></tr><tr><td align="center" style="padding:20px;">${L(E('boxLabel'))}<div style="font-size:28px;line-height:38px;font-weight:bold;color:#7b571f;">${TOT}</div><div style="font-size:14px;line-height:22px;padding:6px 0 16px;">${E('note')}</div><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#7b571f" style="padding:12px 26px;border-radius:8px;"><a href="@{outputs('Noi_dung_email')?['link']}#/don-hang/${OC}" style="font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;">${E('button')} &rarr;</a></td></tr></table></td></tr>`),
  card(`<tr><td style="padding:14px 20px;">${L(E('products'))}</td></tr><tr><td style="padding:0 20px;">${T}>@{variables('StrProduct')}</table></td></tr><tr><td style="padding:0 20px;">${T} style="border-top:1px solid #efe9df;"><tr><td style="padding:16px 0;font-size:14px;">Tổng cộng</td><td align="right" style="padding:16px 0;font-size:18px;font-weight:bold;color:#7b571f;white-space:nowrap;">${TOT}</td></tr></table></td></tr>`),
  `<tr><td align="center" style="padding:6px 28px 20px;font-size:12px;line-height:20px;color:${MU};">Trân trọng,<br><strong>Hệ thống Thanh lý tài sản</strong><br><br>Cần hỗ trợ? Liên hệ <strong>Bộ phận Quản lý tài sản</strong>.<br>Email này được gửi tự động, vui lòng không trả lời.</td></tr>`,
  `<tr><td><img src="https://i.ibb.co/FvwzSRh/mag-email-footer.png" alt="" width="680" style="display:block;border:0;width:100%;height:auto;"></td></tr></table></td></tr></table>`
].join('');

const I = k => `items('Apply_to_each')?['${k}']`;
const ROW = `<tr><td width="96" valign="top" style="padding:16px 0;border-top:1px solid #efe9df;">@{if(empty(${I('imageUrl')}),'<div style="width:96px;padding:38px 0;background:#f4efe7;color:#74664f;font-size:12px;line-height:20px;text-align:center;">Chưa có ảnh</div>',concat('<img width="96" alt="" style="display:block;border:0;width:96px;height:auto;" src="',${I('imageUrl')},'">'))}</td><td valign="top" style="padding:16px 0 16px 16px;border-top:1px solid #efe9df;"><div style="font-size:15px;line-height:22px;font-weight:bold;color:#111111;">@{${I('productName')}}</div><div style="font-size:13px;line-height:21px;color:#74664f;">Tình trạng: @{${I('variant')}}<br>Số lượng: @{${I('quantity')}} &times; @{formatNumber(${I('price')},'C0','vi-VN')}</div><div style="font-size:15px;line-height:24px;padding-top:4px;font-weight:bold;color:#7b571f;">@{formatNumber(mul(${I('quantity')},${I('price')}),'C0','vi-VN')}</div></td></tr>`;

// ---- Định nghĩa flow ----
const str = { type: 'string' };
const num = { type: 'number' };
const DESC = 'Gửi email tạo đơn, xác nhận thanh toán và bàn giao cho web part Thanh lý tài sản.';
const definition = {
  name: FLOW,
  id: '/providers/Microsoft.Flow/flows/' + FLOW,
  type: 'Microsoft.Flow/flows',
  properties: {
    apiId: '/providers/Microsoft.PowerApps/apis/shared_logicflows',
    displayName: NAME,
    description: DESC,
    definition: {
      $schema: 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#',
      contentVersion: '1.0.0.0',
      parameters: { $authentication: { defaultValue: {}, type: 'SecureObject' }, $connections: { defaultValue: {}, type: 'Object' } },
      triggers: {
        manual: {
          type: 'Request',
          kind: 'Http',
          inputs: {
            triggerAuthenticationType: 'All',
            schema: {
              type: 'object',
              properties: {
                recipient: str, buyerName: str, type: str,
                order: { type: 'object', properties: { orderCode: str, orderDateTime: str, totalAmount: num } },
                products: { type: 'array', items: { type: 'object', properties: { productName: str, variant: str, quantity: num, price: num, imageUrl: str }, required: ['productName', 'variant', 'quantity', 'price'] } }
              }
            }
          }
        }
      },
      actions: {
        Initialize_variable: { runAfter: {}, type: 'InitializeVariable', inputs: { variables: [{ name: 'StrProduct', type: 'string' }] } },
        Apply_to_each: {
          runAfter: { Initialize_variable: ['Succeeded'] },
          type: 'Foreach',
          foreach: "@triggerBody()?['products']",
          actions: { Append_to_string_variable: { runAfter: {}, type: 'AppendToStringVariable', inputs: { name: 'StrProduct', value: ROW } } }
        },
        Noi_dung_email: { runAfter: { Apply_to_each: ['Succeeded'] }, type: 'Compose', inputs: CONTENT },
        Khung_HTML: { runAfter: { Noi_dung_email: ['Succeeded'] }, type: 'Compose', inputs: HTML },
        Gui_email: {
          runAfter: { Khung_HTML: ['Succeeded'] },
          type: 'OpenApiConnection',
          inputs: {
            host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'SendEmailV2' },
            parameters: {
              'emailMessage/To': "@triggerBody()?['recipient']",
              // Cố ý không dùng "?": loại email lạ thì flow báo lỗi thay vì gửi thư trống.
              'emailMessage/Subject': `[Thanh lý tài sản] @{outputs('Noi_dung_email')[triggerBody()['type']]['subject']} ${OC}`,
              'emailMessage/Body': "@{outputs('Khung_HTML')}",
              'emailMessage/Importance': 'Normal'
            },
            authentication: "@parameters('$authentication')",
            retryPolicy: { type: 'exponential', count: 8, interval: 'PT30S' }
          }
        }
      }
    },
    connectionReferences: { shared_office365: { connectionName: 'shared_office365', source: 'Embedded', id: '/providers/Microsoft.PowerApps/apis/shared_office365', tier: 'NotSpecified' } },
    flowFailureAlertSubscribed: false,
    isManaged: false
  }
};

const manifest = {
  schema: '1.0',
  details: { displayName: NAME, description: DESC, createdTime: new Date().toISOString(), packageTelemetryId: '5d1f7a90-3c42-4b6e-8e17-90ab4cd2f613', creator: 'N/A', sourceEnvironment: '' },
  resources: {
    [FLOW]: { type: 'Microsoft.Flow/flows', suggestedCreationType: 'New', creationType: 'Existing, New, Update', details: { displayName: NAME }, configurableBy: 'User', hierarchy: 'Root', dependsOn: [API, CONN] },
    [API]: { id: '/providers/Microsoft.PowerApps/apis/shared_office365', name: 'shared_office365', type: 'Microsoft.PowerApps/apis', suggestedCreationType: 'Existing', details: { displayName: 'Office 365 Outlook' }, configurableBy: 'System', hierarchy: 'Child', dependsOn: [] },
    [CONN]: { type: 'Microsoft.PowerApps/apis/connections', suggestedCreationType: 'Existing', creationType: 'Existing', details: { displayName: 'Office 365 Outlook' }, configurableBy: 'User', hierarchy: 'Child', dependsOn: [API] }
  }
};

const zip = new JSZip();
const base = 'Microsoft.Flow/flows/';
const opt = { createFolders: false };
zip.file(base + 'manifest.json', JSON.stringify({ packageSchemaVersion: '1.0', flowAssets: { assetPaths: [FLOW] } }), opt);
zip.file(base + FLOW + '/apisMap.json', JSON.stringify({ shared_office365: API }), opt);
zip.file(base + FLOW + '/connectionsMap.json', JSON.stringify({ shared_office365: CONN }), opt);
zip.file(base + FLOW + '/definition.json', JSON.stringify(definition), opt);
zip.file('manifest.json', JSON.stringify(manifest), opt);
zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }).then(buffer => {
  const out = path.join(__dirname, NAME + '.zip');
  fs.writeFileSync(out, buffer);
  console.log('Đã tạo', out, buffer.length, 'bytes');
});
