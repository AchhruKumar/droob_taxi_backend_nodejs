function trimStringsDeep(obj) {
  if (typeof obj === 'string') {
    return obj.trim();
  }

  if (Array.isArray(obj)) {
    return obj.map(function (item) {
      return trimStringsDeep(item);
    });
  }

  if (obj !== null && typeof obj === 'object') {
    var trimmedObj = {};
    for (var key in obj) {
      if (obj.hasOwnProperty(key)) {
        trimmedObj[key] = trimStringsDeep(obj[key]);
      }
    }
    return trimmedObj;
  }

  return obj;
}


export {
    trimStringsDeep
}